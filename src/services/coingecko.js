const axios = require("axios");

const BASE_URL =
  process.env.COINGECKO_BASE_URL || "https://api.coingecko.com/api/v3";

// Axios instance with timeout and headers
const cgClient = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    Accept: "application/json",
    "User-Agent": "token-analytics-api/1.0",
  },
});

/**
 * Fetch detailed token data from CoinGecko /coins/{id}
 */
async function fetchTokenData(tokenId) {
  try {
    const response = await cgClient.get(`/coins/${tokenId}`, {
      params: {
        localization: false,
        tickers: false,
        community_data: false,
        developer_data: false,
        sparkline: false,
      },
    });

    const data = response.data;
    const md = data.market_data || {};

    return {
      id: data.id,
      symbol: data.symbol,
      name: data.name,
      description: data.description?.en?.slice(0, 500) || "",
      categories: data.categories?.slice(0, 5) || [],
      market_data: {
        current_price_usd: md.current_price?.usd ?? null,
        market_cap_usd: md.market_cap?.usd ?? null,
        total_volume_usd: md.total_volume?.usd ?? null,
        price_change_percentage_24h: md.price_change_percentage_24h ?? null,
        price_change_percentage_7d: md.price_change_percentage_7d ?? null,
        price_change_percentage_30d: md.price_change_percentage_30d ?? null,
        ath_usd: md.ath?.usd ?? null,
        atl_usd: md.atl?.usd ?? null,
        circulating_supply: md.circulating_supply ?? null,
        total_supply: md.total_supply ?? null,
        market_cap_rank: data.market_cap_rank ?? null,
      },
    };
  } catch (err) {
    if (err.response?.status === 404) {
      const notFound = new Error(`Token '${tokenId}' not found on CoinGecko`);
      notFound.status = 404;
      throw notFound;
    }
    if (err.response?.status === 429) {
      const rateLimit = new Error(
        "CoinGecko rate limit exceeded. Please wait and try again.",
      );
      rateLimit.status = 429;
      throw rateLimit;
    }
    throw err;
  }
}

/**
 * Fetch historical market chart data for a token
 */
async function fetchMarketChart(tokenId, vsCurrency = "usd", days = 30) {
  try {
    const response = await cgClient.get(`/coins/${tokenId}/market_chart`, {
      params: {
        vs_currency: vsCurrency,
        days: days,
        interval: days <= 1 ? "hourly" : "daily",
      },
    });

    const prices = response.data.prices || [];

    // Summarize: min, max, first, last price
    const priceValues = prices.map(([, price]) => price);
    const summary = {
      data_points: priceValues.length,
      min_price: priceValues.length ? Math.min(...priceValues) : null,
      max_price: priceValues.length ? Math.max(...priceValues) : null,
      start_price: priceValues[0] ?? null,
      end_price: priceValues[priceValues.length - 1] ?? null,
      price_change_pct:
        priceValues.length >= 2
          ? (
              ((priceValues[priceValues.length - 1] - priceValues[0]) /
                priceValues[0]) *
              100
            ).toFixed(2)
          : null,
    };

    return summary;
  } catch (err) {
    // Non-fatal: return null if chart fetch fails
    console.warn(`Could not fetch market chart for ${tokenId}:`, err.message);
    return null;
  }
}

module.exports = { fetchTokenData, fetchMarketChart };
