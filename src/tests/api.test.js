const request = require("supertest");
const app = require("../index");
const { parseAIResponse, buildPrompt } = require("../services/aiService");
const { isValidAddress } = require("../services/hyperliquid");

// ─────────────────────────────────────────────
// AI Service Unit Tests
// ─────────────────────────────────────────────
describe("AI Service - parseAIResponse", () => {
  test("parses valid JSON string", () => {
    const raw = JSON.stringify({
      sentiment: "Bullish",
      reasoning: "Strong upward momentum",
      key_factors: ["volume", "price"],
      risk_level: "Medium",
      short_term_outlook: "Positive",
    });
    const result = parseAIResponse(raw);
    expect(result.sentiment).toBe("Bullish");
    expect(result.reasoning).toBeDefined();
  });

  test("strips markdown code fences", () => {
    const raw =
      '```json\n{"sentiment":"Bearish","reasoning":"Selling pressure"}\n```';
    const result = parseAIResponse(raw);
    expect(result.sentiment).toBe("Bearish");
  });

  test("extracts JSON from surrounding text", () => {
    const raw =
      'Here is my analysis: {"sentiment":"Neutral","reasoning":"Sideways action"} end';
    const result = parseAIResponse(raw);
    expect(result.sentiment).toBe("Neutral");
  });

  test("normalizes invalid sentiment to Neutral", () => {
    const raw = JSON.stringify({
      sentiment: "SUPER BULLISH",
      reasoning: "Test",
    });
    const result = parseAIResponse(raw);
    expect(result.sentiment).toBe("Neutral");
  });

  test("throws on empty input", () => {
    expect(() => parseAIResponse("")).toThrow();
    expect(() => parseAIResponse(null)).toThrow();
  });

  test("throws when required fields missing", () => {
    const raw = JSON.stringify({ sentiment: "Bullish" }); // missing reasoning
    expect(() => parseAIResponse(raw)).toThrow(
      "missing required field: reasoning",
    );
  });

  test("throws on invalid JSON", () => {
    expect(() => parseAIResponse("{invalid json}")).toThrow();
  });
});

describe("AI Service - buildPrompt", () => {
  const mockToken = {
    name: "Bitcoin",
    symbol: "btc",
    categories: ["Cryptocurrency"],
    market_data: {
      current_price_usd: 50000,
      market_cap_usd: 1000000000000,
      total_volume_usd: 30000000000,
      price_change_percentage_24h: 2.5,
      price_change_percentage_7d: 5.1,
      price_change_percentage_30d: -3.2,
      market_cap_rank: 1,
    },
  };

  test("builds prompt with token data", () => {
    const prompt = buildPrompt(mockToken, null);
    expect(prompt).toContain("Bitcoin");
    expect(prompt).toContain("50000");
    expect(prompt).toContain("2.5%");
    expect(prompt).toContain('"sentiment"');
  });

  test("includes chart data when provided", () => {
    const chart = {
      data_points: 30,
      min_price: 40000,
      max_price: 55000,
      price_change_pct: "5.00",
    };
    const prompt = buildPrompt(mockToken, chart);
    expect(prompt).toContain("40000");
    expect(prompt).toContain("55000");
  });
});

// ─────────────────────────────────────────────
// HyperLiquid Wallet Validation
// ─────────────────────────────────────────────
describe("HyperLiquid - isValidAddress", () => {
  test("accepts valid Ethereum address", () => {
    expect(isValidAddress("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045")).toBe(
      true,
    );
  });

  test("rejects address without 0x prefix", () => {
    expect(isValidAddress("d8dA6BF26964aF9D7eEd9e03E53415D37aA96045")).toBe(
      false,
    );
  });

  test("rejects address that is too short", () => {
    expect(isValidAddress("0x1234")).toBe(false);
  });

  test("rejects empty string", () => {
    expect(isValidAddress("")).toBe(false);
  });

  test("rejects random string", () => {
    expect(isValidAddress("not-a-wallet")).toBe(false);
  });
});

// ─────────────────────────────────────────────
// API Integration Tests
// ─────────────────────────────────────────────
describe("Health Check", () => {
  test("GET /health returns 200", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.timestamp).toBeDefined();
  });
});

describe("Token Insight API - Input Validation", () => {
  test("rejects invalid vs_currency", async () => {
    const res = await request(app)
      .post("/api/token/bitcoin/insight")
      .send({ vs_currency: "invalid" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/vs_currency/i);
  });

  test("rejects out-of-range history_days", async () => {
    const res = await request(app)
      .post("/api/token/bitcoin/insight")
      .send({ history_days: 500 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/history_days/i);
  });

  test("rejects history_days below 1", async () => {
    const res = await request(app)
      .post("/api/token/bitcoin/insight")
      .send({ history_days: 0 });
    expect(res.status).toBe(400);
  });
});

describe("HyperLiquid PnL API - Input Validation", () => {
  test("returns 400 when start/end missing", async () => {
    const res = await request(app).get(
      "/api/hyperliquid/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045/pnl",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Missing required/i);
  });

  test("returns 400 for invalid date format", async () => {
    const res = await request(app)
      .get("/api/hyperliquid/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045/pnl")
      .query({ start: "01-01-2025", end: "31-01-2025" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/date format/i);
  });

  test("returns 400 for date range over 90 days", async () => {
    const res = await request(app)
      .get("/api/hyperliquid/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045/pnl")
      .query({ start: "2025-01-01", end: "2025-06-01" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/90 days/i);
  });

  test("returns 400 for invalid wallet address", async () => {
    const res = await request(app)
      .get("/api/hyperliquid/invalid-wallet/pnl")
      .query({ start: "2025-01-01", end: "2025-01-07" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid wallet/i);
  });
});

describe("404 Handler", () => {
  test("returns 404 for unknown routes", async () => {
    const res = await request(app).get("/api/unknown/route");
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
    expect(res.body.available_routes).toBeDefined();
  });
});
