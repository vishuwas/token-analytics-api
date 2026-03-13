require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const { rateLimit } = require("express-rate-limit");

const tokenRoutes = require("./routes/token");
const hyperliquidRoutes = require("./routes/hyperliquid");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");

const app = express();
const PORT = process.env.PORT || 3000;

// Security & utility middleware
app.use(helmet());
app.use(cors());
app.use(morgan("dev"));
app.use(express.json());

// Rate limiting: 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  message: { error: "Too many requests, please try again later." },
});
app.use("/api", limiter);

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: "1.0.0",
    ai_provider: process.env.AI_PROVIDER || "mock",
  });
});

// API Routes
app.use("/api/token", tokenRoutes);
app.use("/api/hyperliquid", hyperliquidRoutes);

// Error handlers (must be last)
app.use(notFoundHandler);
app.use(errorHandler);

// Only start server if not in test mode
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`\n🚀 Token Analytics API running on http://localhost:${PORT}`);
    console.log(`📊 AI Provider: ${process.env.AI_PROVIDER || "mock"}`);
    console.log(`🔍 Health check: http://localhost:${PORT}/health\n`);
  });
}

module.exports = app;
