/**
 * 404 Not Found handler
 */
const notFoundHandler = (req, res, next) => {
  res.status(404).json({
    error: "Route not found",
    path: req.originalUrl,
    method: req.method,
    available_routes: [
      "POST /api/token/:id/insight",
      "GET  /api/hyperliquid/:wallet/pnl?start=YYYY-MM-DD&end=YYYY-MM-DD",
      "GET  /health",
    ],
  });
};

/**
 * Global error handler
 */
const errorHandler = (err, req, res, next) => {
  console.error("Unhandled error:", err.message);

  // Axios / external API errors
  if (err.response) {
    return res.status(err.response.status || 502).json({
      error: "External API error",
      message: err.response.data?.error || err.message,
      status: err.response.status,
    });
  }

  // Network errors (no response)
  if (err.request) {
    return res.status(503).json({
      error: "Service unavailable",
      message: "Could not reach external API. Please try again later.",
    });
  }

  // Validation errors
  if (err.name === "ValidationError") {
    return res
      .status(400)
      .json({ error: "Validation error", message: err.message });
  }

  // Default 500
  res.status(500).json({
    error: "Internal server error",
    message:
      process.env.NODE_ENV === "development"
        ? err.message
        : "Something went wrong",
  });
};

module.exports = { errorHandler, notFoundHandler };
