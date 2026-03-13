const express = require("express");
const router = express.Router();
const { fetchTokenData, fetchMarketChart } = require("../services/coingecko");
const { getAIInsight } = require("../services/aiService");

/**
 * POST /api/token/:id/insight
 * Fetches CoinGecko data + AI insight for a token
 */
router.post("/:id/insight", async (req, res, next) => {
  try {
    const tokenId = req.params.id.toLowerCase().trim();

    if (!tokenId || tokenId.length < 1) {
      return res.status(400).json({ error: "Token ID is required" });
    }

    const { vs_currency = "usd", history_days = 30 } = req.body;

    // Validate inputs
    if (!["usd", "eur", "gbp", "btc", "eth"].includes(vs_currency)) {
      return res
        .status(400)
        .json({
          error: "Invalid vs_currency. Supported: usd, eur, gbp, btc, eth",
        });
    }

    const days = parseInt(history_days);
    if (isNaN(days) || days < 1 || days > 365) {
      return res
        .status(400)
        .json({ error: "history_days must be between 1 and 365" });
    }

    console.log(`📊 Fetching insight for: ${tokenId}`);

    // Step 1: Fetch token data and market chart in parallel
    const [tokenData, chartSummary] = await Promise.all([
      fetchTokenData(tokenId),
      fetchMarketChart(tokenId, vs_currency, days),
    ]);

    // Step 2 & 3: Build prompt and call AI
    const { insight, model, warning } = await getAIInsight(
      tokenData,
      chartSummary,
    );

    // Step 4 & 5: Assemble and return response
    const response = {
      source: "coingecko",
      token: {
        id: tokenData.id,
        symbol: tokenData.symbol,
        name: tokenData.name,
        market_data: {
          current_price_usd: tokenData.market_data.current_price_usd,
          market_cap_usd: tokenData.market_data.market_cap_usd,
          total_volume_usd: tokenData.market_data.total_volume_usd,
          price_change_percentage_24h:
            tokenData.market_data.price_change_percentage_24h,
          price_change_percentage_7d:
            tokenData.market_data.price_change_percentage_7d,
          market_cap_rank: tokenData.market_data.market_cap_rank,
        },
      },
      price_history: chartSummary
        ? {
            period_days: days,
            currency: vs_currency,
            ...chartSummary,
          }
        : null,
      insight,
      model,
      ...(warning && { warning }),
      timestamp: new Date().toISOString(),
    };

    res.json(response);
  } catch (err) {
    // Pass to global error handler
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
});

module.exports = router;
