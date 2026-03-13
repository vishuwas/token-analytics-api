const axios = require("axios");

/**
 * Build the structured prompt from token data
 */
function buildPrompt(tokenData, chartSummary) {
  const md = tokenData.market_data;
  const chart = chartSummary;

  return `You are a cryptocurrency market analyst. Analyze the following token data and return ONLY a valid JSON object.

TOKEN DATA:
- Name: ${tokenData.name} (${tokenData.symbol?.toUpperCase()})
- Current Price: $${md.current_price_usd}
- Market Cap: $${md.market_cap_usd?.toLocaleString()}
- 24h Volume: $${md.total_volume_usd?.toLocaleString()}
- 24h Change: ${md.price_change_percentage_24h}%
- 7d Change: ${md.price_change_percentage_7d}%
- 30d Change: ${md.price_change_percentage_30d}%
- Market Cap Rank: #${md.market_cap_rank}
${
  chart
    ? `- ${chart.data_points}-day Price Range: $${chart.min_price?.toFixed(4)} - $${chart.max_price?.toFixed(4)}
- Period Price Change: ${chart.price_change_pct}%`
    : ""
}
- Categories: ${tokenData.categories?.join(", ")}

Respond ONLY with this exact JSON structure (no markdown, no extra text):
{
  "sentiment": "Bullish" | "Bearish" | "Neutral",
  "reasoning": "2-3 sentence market analysis based on the data",
  "key_factors": ["factor1", "factor2", "factor3"],
  "risk_level": "Low" | "Medium" | "High",
  "short_term_outlook": "1-2 sentence outlook for next 7 days"
}`;
}

/**
 * Parse and validate AI response to ensure it's valid JSON with required fields
 */
function parseAIResponse(rawText) {
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Empty response from AI model");
  }

  // Strip markdown code fences if present
  let cleaned = rawText.trim();
  cleaned = cleaned
    .replace(/^```(?:json)?\n?/i, "")
    .replace(/\n?```$/i, "")
    .trim();

  // Extract JSON object if wrapped in extra text
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("No JSON object found in AI response");
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch (e) {
    throw new Error(`Invalid JSON from AI: ${e.message}`);
  }

  // Validate required fields
  const required = ["sentiment", "reasoning"];
  for (const field of required) {
    if (!parsed[field]) {
      throw new Error(`AI response missing required field: ${field}`);
    }
  }

  // Normalize sentiment
  const validSentiments = ["Bullish", "Bearish", "Neutral"];
  if (!validSentiments.includes(parsed.sentiment)) {
    parsed.sentiment = "Neutral";
  }

  return parsed;
}

/**
 * Call OpenAI API
 */
async function callOpenAI(prompt) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === "your_openai_api_key_here") {
    throw new Error("OPENAI_API_KEY not configured in .env");
  }

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const response = await axios.post(
    "https://api.openai.com/v1/chat/completions",
    {
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 500,
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      timeout: 30000,
    },
  );

  const text = response.data.choices[0]?.message?.content;
  return {
    raw: text,
    provider: "openai",
    model,
  };
}

/**
 * Call HuggingFace Inference API
 */
async function callHuggingFace(prompt) {
  const apiKey = process.env.HUGGINGFACE_API_KEY;
  if (!apiKey || apiKey === "your_huggingface_api_key_here") {
    throw new Error("HUGGINGFACE_API_KEY not configured in .env");
  }

  const model =
    process.env.HUGGINGFACE_MODEL || "mistralai/Mistral-7B-Instruct-v0.2";

  const response = await axios.post(
    `https://api-inference.huggingface.co/models/${model}`,
    {
      inputs: `<s>[INST] ${prompt} [/INST]`,
      parameters: {
        max_new_tokens: 500,
        temperature: 0.3,
        return_full_text: false,
      },
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      timeout: 60000,
    },
  );

  const text = Array.isArray(response.data)
    ? response.data[0]?.generated_text
    : response.data?.generated_text;

  return {
    raw: text,
    provider: "huggingface",
    model,
  };
}

/**
 * Mock AI — used when AI_PROVIDER=mock (no API key needed)
 * Returns deterministic insight based on market data in prompt
 */
function callMock(prompt) {
  // Extract 24h change from prompt to make mock realistic
  const changeMatch = prompt.match(/24h Change: ([-\d.]+)%/);
  const change = changeMatch ? parseFloat(changeMatch[1]) : 0;

  let sentiment = "Neutral";
  if (change > 2) sentiment = "Bullish";
  else if (change < -2) sentiment = "Bearish";

  const mockInsight = {
    sentiment,
    reasoning: `The token shows a ${Math.abs(change).toFixed(2)}% price ${change >= 0 ? "increase" : "decrease"} over 24 hours. ${
      sentiment === "Bullish"
        ? "Positive momentum suggests continued buying interest."
        : sentiment === "Bearish"
          ? "Selling pressure dominates the current market structure."
          : "Market is consolidating with no clear directional bias."
    }`,
    key_factors: ["Volume trends", "24h price action", "Market cap rank"],
    risk_level:
      Math.abs(change) > 10 ? "High" : Math.abs(change) > 5 ? "Medium" : "Low",
    short_term_outlook: `Expect ${sentiment === "Bullish" ? "continued upward" : sentiment === "Bearish" ? "further downward" : "sideways"} price action in the near term.`,
  };

  return {
    raw: JSON.stringify(mockInsight),
    provider: "mock",
    model: "rule-based-mock-v1",
  };
}

/**
 * Main AI dispatcher — routes to correct provider based on AI_PROVIDER env var
 */
async function getAIInsight(tokenData, chartSummary) {
  const provider = (process.env.AI_PROVIDER || "mock").toLowerCase();
  const prompt = buildPrompt(tokenData, chartSummary);

  let result;
  try {
    if (provider === "openai") {
      result = await callOpenAI(prompt);
    } else if (provider === "huggingface") {
      result = await callHuggingFace(prompt);
    } else {
      result = callMock(prompt);
    }

    const insight = parseAIResponse(result.raw);
    return {
      insight,
      model: { provider: result.provider, model: result.model },
    };
  } catch (err) {
    // Fallback to mock if real provider fails
    if (provider !== "mock") {
      console.warn(
        `AI provider '${provider}' failed (${err.message}), falling back to mock`,
      );
      result = callMock(prompt);
      const insight = parseAIResponse(result.raw);
      return {
        insight,
        model: { provider: "mock (fallback)", model: result.model },
        warning: `Primary AI provider failed: ${err.message}`,
      };
    }
    throw err;
  }
}

module.exports = { getAIInsight, buildPrompt, parseAIResponse };
