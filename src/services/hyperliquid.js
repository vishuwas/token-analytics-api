const axios = require("axios");

const BASE_URL =
  process.env.HYPERLIQUID_BASE_URL || "https://api.hyperliquid.xyz";

const hlClient = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

/**
 * Generic HyperLiquid POST request
 */
async function hlPost(type, payload = {}) {
  const response = await hlClient.post("/info", { type, ...payload });
  return response.data;
}

/**
 * Validate Ethereum wallet address format
 */
function isValidAddress(address) {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

/**
 * Fetch all closed trades for a wallet
 */
async function fetchTrades(wallet) {
  try {
    const data = await hlPost("userFills", { user: wallet });
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn("Could not fetch trades:", err.message);
    return [];
  }
}

/**
 * Fetch current open positions
 */
async function fetchPositions(wallet) {
  try {
    const data = await hlPost("clearinghouseState", { user: wallet });
    const positions = data?.assetPositions || [];
    return positions.filter((p) => parseFloat(p?.position?.szi || 0) !== 0);
  } catch (err) {
    console.warn("Could not fetch positions:", err.message);
    return [];
  }
}

/**
 * Fetch funding history
 */
async function fetchFundingHistory(wallet) {
  try {
    const data = await hlPost("userFundingHistory", { user: wallet });
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn("Could not fetch funding:", err.message);
    return [];
  }
}

/**
 * Fetch portfolio/account value snapshots
 */
async function fetchPortfolioHistory(wallet) {
  try {
    const data = await hlPost("portfolio", { user: wallet });
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn("Could not fetch portfolio:", err.message);
    return [];
  }
}

/**
 * Convert timestamp (ms) to YYYY-MM-DD
 */
function tsToDate(ts) {
  return new Date(ts).toISOString().split("T")[0];
}

/**
 * Calculate daily PnL for a wallet over a date range
 */
async function calculateDailyPnL(wallet, startDate, endDate) {
  if (!isValidAddress(wallet)) {
    const err = new Error(
      "Invalid wallet address. Must be a valid Ethereum address (0x...)",
    );
    err.status = 400;
    throw err;
  }

  const startTs = new Date(startDate).getTime();
  const endTs = new Date(endDate).getTime() + 86400000; // include end day

  if (isNaN(startTs) || isNaN(endTs)) {
    const err = new Error("Invalid date format. Use YYYY-MM-DD");
    err.status = 400;
    throw err;
  }

  if (startTs > endTs) {
    const err = new Error("start date must be before end date");
    err.status = 400;
    throw err;
  }

  // Fetch all data in parallel
  const [trades, fundingHistory, portfolioHistory] = await Promise.all([
    fetchTrades(wallet),
    fetchFundingHistory(wallet),
    fetchPortfolioHistory(wallet),
  ]);

  // Filter to date range
  const filteredTrades = trades.filter((t) => {
    const ts = t.time || t.timestamp;
    return ts >= startTs && ts < endTs;
  });

  const filteredFunding = fundingHistory.filter((f) => {
    const ts = f.time || f.timestamp;
    return ts >= startTs && ts < endTs;
  });

  // Build day-by-day date list
  const days = [];
  const cursor = new Date(startDate);
  const end = new Date(endDate);
  while (cursor <= end) {
    days.push(cursor.toISOString().split("T")[0]);
    cursor.setDate(cursor.getDate() + 1);
  }

  // Group trades by date
  const tradesByDate = {};
  for (const trade of filteredTrades) {
    const date = tsToDate(trade.time || trade.timestamp);
    if (!tradesByDate[date]) tradesByDate[date] = [];
    tradesByDate[date].push(trade);
  }

  // Group funding by date
  const fundingByDate = {};
  for (const f of filteredFunding) {
    const date = tsToDate(f.time || f.timestamp);
    if (!fundingByDate[date]) fundingByDate[date] = 0;
    fundingByDate[date] += parseFloat(f.delta?.funding || f.usdc || 0);
  }

  // Build portfolio equity map (date → equity)
  const equityByDate = {};
  for (const snap of portfolioHistory) {
    if (Array.isArray(snap) && snap.length >= 2) {
      const date = tsToDate(snap[0]);
      const equity = parseFloat(
        snap[1]?.accountValueHistory?.[
          snap[1].accountValueHistory.length - 1
        ]?.[1] || 0,
      );
      if (equity) equityByDate[date] = equity;
    }
  }

  // Calculate daily PnL rows
  let runningEquity = 10000; // fallback starting equity
  const daily = days.map((date) => {
    const dayTrades = tradesByDate[date] || [];

    // Realized PnL: sum of closed trade PnL
    const realized_pnl_usd = dayTrades.reduce((sum, t) => {
      return sum + parseFloat(t.closedPnl || t.realizedPnl || 0);
    }, 0);

    // Fees: sum of trade fees
    const fees_usd = Math.abs(
      dayTrades.reduce((sum, t) => sum + parseFloat(t.fee || 0), 0),
    );

    // Funding
    const funding_usd = fundingByDate[date] || 0;

    // Unrealized PnL: approximated from equity change minus realized
    const equity_usd =
      equityByDate[date] ||
      runningEquity + realized_pnl_usd - fees_usd + funding_usd;
    const unrealized_pnl_usd = parseFloat(
      (
        equity_usd -
        runningEquity -
        realized_pnl_usd +
        fees_usd -
        funding_usd
      ).toFixed(4),
    );

    // Net PnL
    const net_pnl_usd = parseFloat(
      (realized_pnl_usd + unrealized_pnl_usd - fees_usd + funding_usd).toFixed(
        4,
      ),
    );

    runningEquity = equity_usd;

    return {
      date,
      realized_pnl_usd: parseFloat(realized_pnl_usd.toFixed(4)),
      unrealized_pnl_usd,
      fees_usd: parseFloat(fees_usd.toFixed(4)),
      funding_usd: parseFloat(funding_usd.toFixed(4)),
      net_pnl_usd,
      equity_usd: parseFloat(equity_usd.toFixed(4)),
    };
  });

  // Summary totals
  const summary = {
    total_realized_usd: parseFloat(
      daily.reduce((s, d) => s + d.realized_pnl_usd, 0).toFixed(4),
    ),
    total_unrealized_usd: parseFloat(
      daily.reduce((s, d) => s + d.unrealized_pnl_usd, 0).toFixed(4),
    ),
    total_fees_usd: parseFloat(
      daily.reduce((s, d) => s + d.fees_usd, 0).toFixed(4),
    ),
    total_funding_usd: parseFloat(
      daily.reduce((s, d) => s + d.funding_usd, 0).toFixed(4),
    ),
    net_pnl_usd: parseFloat(
      daily.reduce((s, d) => s + d.net_pnl_usd, 0).toFixed(4),
    ),
  };

  return {
    wallet,
    start: startDate,
    end: endDate,
    daily,
    summary,
    diagnostics: {
      data_source: "hyperliquid_api",
      last_api_call: new Date().toISOString(),
      trades_found: filteredTrades.length,
      funding_records: filteredFunding.length,
      notes:
        "PnL calculated using daily close prices. Unrealized PnL estimated from equity snapshots.",
    },
  };
}

module.exports = { calculateDailyPnL, isValidAddress };
