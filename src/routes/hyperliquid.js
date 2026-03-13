const express = require("express");
const router = express.Router();
const { calculateDailyPnL } = require("../services/hyperliquid");

/**
 * GET /api/hyperliquid/:wallet/pnl?start=YYYY-MM-DD&end=YYYY-MM-DD
 * Returns daily PnL breakdown for a HyperLiquid wallet
 */
router.get("/:wallet/pnl", async (req, res, next) => {
  try {
    const { wallet } = req.params;
    const { start, end } = req.query;

    // Validate required params
    if (!start || !end) {
      return res.status(400).json({
        error: "Missing required query parameters",
        required: { start: "YYYY-MM-DD", end: "YYYY-MM-DD" },
        example: `/api/hyperliquid/${wallet}/pnl?start=2025-01-01&end=2025-01-31`,
      });
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(start) || !dateRegex.test(end)) {
      return res.status(400).json({
        error: "Invalid date format. Use YYYY-MM-DD",
        received: { start, end },
      });
    }

    // Validate date range (max 90 days to prevent abuse)
    const startTs = new Date(start).getTime();
    const endTs = new Date(end).getTime();
    const diffDays = (endTs - startTs) / (1000 * 60 * 60 * 24);

    if (diffDays > 90) {
      return res.status(400).json({
        error: "Date range too large. Maximum 90 days per request.",
        days_requested: Math.ceil(diffDays),
      });
    }

    console.log(`📈 Fetching PnL for wallet: ${wallet} (${start} → ${end})`);

    const result = await calculateDailyPnL(wallet, start, end);

    res.json(result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
});

module.exports = router;
