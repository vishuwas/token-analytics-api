# Token Insight & Analytics API

A Node.js/Express backend that combines **CoinGecko** market data, **AI-powered analysis**, and **HyperLiquid** wallet PnL tracking into a clean REST API.

---

## 📁 Project Structure

```
token-analytics-api/
├── src/
│   ├── index.js                  # Express app entry point
│   ├── routes/
│   │   ├── token.js              # POST /api/token/:id/insight
│   │   └── hyperliquid.js        # GET  /api/hyperliquid/:wallet/pnl
│   ├── services/
│   │   ├── coingecko.js          # CoinGecko API integration
│   │   ├── aiService.js          # OpenAI / HuggingFace / Mock AI
│   │   └── hyperliquid.js        # HyperLiquid data + PnL calc
│   ├── middleware/
│   │   └── errorHandler.js       # Global error handling
│   └── tests/
│       └── api.test.js           # Jest unit + integration tests
├── .env                          # Your local secrets (never commit)
├── .env.example                  # Template for env vars
├── Dockerfile
├── docker-compose.yml
└── package.json
```

---

## 🚀 Quick Start (Recommended: Docker)

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed
- [VS Code](https://code.visualstudio.com/) (recommended editor)
- [Postman](https://www.postman.com/downloads/) for testing

### Step 1 — Clone & enter the project

```bash
git clone <your-repo-url>
cd token-analytics-api
```

### Step 2 — Set up environment variables

```bash
# Copy the template
cp .env.example .env
```

Open `.env` in VS Code and configure (see [AI Setup](#-ai-setup) below):

```env
PORT=3000
AI_PROVIDER=mock       # Start with mock — no API key needed!
```

### Step 3 — Run with Docker

```bash
# Build and start
docker-compose up --build

# Or run in background
docker-compose up -d --build
```

### Step 4 — Test it works

Open your browser or Postman and visit:

```
GET http://localhost:3000/health
```

You should see:

```json
{ "status": "ok", "timestamp": "...", "ai_provider": "mock" }
```

### Stop the server

```bash
docker-compose down
```

---

## 🖥 Local Setup (Without Docker)

### Prerequisites

- [Node.js 18+](https://nodejs.org/) installed
- Run `node --version` to check

```bash
# Install dependencies
npm install

# Start development server (auto-restarts on file changes)
npm run dev

# Or start production server
npm start
```

---

## 🤖 AI Setup

The API supports three AI providers. Set `AI_PROVIDER` in your `.env`:

### Option 1: Mock (Default — No API key needed)

Best for development and testing.

```env
AI_PROVIDER=mock
```

Returns rule-based insights based on real market data. No API key required.

---

### Option 2: OpenAI (Best quality)

1. Go to [platform.openai.com](https://platform.openai.com/signup) and create an account
2. Navigate to **API Keys** → **Create new secret key**
3. Add to `.env`:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=sk-your-key-here
OPENAI_MODEL=gpt-4o-mini
```

### Option 3: Hugging Face (Free, open source models)

1. Sign up at [huggingface.co](https://huggingface.co/join)
2. Go to **Settings → Access Tokens** → **New token** (read permission)
3. Add to `.env`:

```env
AI_PROVIDER=huggingface
HUGGINGFACE_API_KEY=hf_your-key-here
HUGGINGFACE_MODEL=mistralai/Mistral-7B-Instruct-v0.2
```

> Note: First request may be slow (model loads on demand). Free tier has rate limits.

---

## 📡 API Endpoints

### 1. Token Insight

**`POST /api/token/:id/insight`**

Fetches CoinGecko market data + AI analysis for any crypto token.

**URL parameter:** `id` — CoinGecko token ID (e.g., `bitcoin`, `ethereum`, `chainlink`)

**Request body (optional):**

```json
{
  "vs_currency": "usd",
  "history_days": 30
}
```

**Example request (Postman or curl):**

```bash
curl -X POST http://localhost:3000/api/token/bitcoin/insight \
  -H "Content-Type: application/json" \
  -d '{"vs_currency": "usd", "history_days": 30}'
```

**Example response:**

```json
{
  "source": "coingecko",
  "token": {
    "id": "bitcoin",
    "symbol": "btc",
    "name": "Bitcoin",
    "market_data": {
      "current_price_usd": 65432.1,
      "market_cap_usd": 1280000000000,
      "total_volume_usd": 35000000000,
      "price_change_percentage_24h": 1.85,
      "price_change_percentage_7d": 4.2,
      "market_cap_rank": 1
    }
  },
  "price_history": {
    "period_days": 30,
    "currency": "usd",
    "min_price": 58000,
    "max_price": 71000,
    "price_change_pct": "5.10"
  },
  "insight": {
    "sentiment": "Bullish",
    "reasoning": "Bitcoin shows strong 24h momentum with increasing volume.",
    "key_factors": [
      "Rising volume",
      "Positive 7d trend",
      "High market cap rank"
    ],
    "risk_level": "Medium",
    "short_term_outlook": "Expect continued upward price action in the near term."
  },
  "model": { "provider": "mock", "model": "rule-based-mock-v1" },
  "timestamp": "2025-03-13T12:00:00.000Z"
}
```

---

### 2. HyperLiquid Wallet PnL

**`GET /api/hyperliquid/:wallet/pnl?start=YYYY-MM-DD&end=YYYY-MM-DD`**

Returns daily Profit & Loss breakdown for a HyperLiquid wallet.

**Parameters:**
| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `wallet` | string | ✅ | Ethereum wallet address (0x...) |
| `start` | query | ✅ | Start date (YYYY-MM-DD) |
| `end` | query | ✅ | End date (YYYY-MM-DD, max 90 days range) |

**Example request:**

```bash
curl "http://localhost:3000/api/hyperliquid/0xYourWalletAddress/pnl?start=2025-01-01&end=2025-01-07"
```

**Example response:**

```json
{
  "wallet": "0xabc123...",
  "start": "2025-01-01",
  "end": "2025-01-07",
  "daily": [
    {
      "date": "2025-01-01",
      "realized_pnl_usd": 120.5,
      "unrealized_pnl_usd": -15.3,
      "fees_usd": 2.1,
      "funding_usd": -0.5,
      "net_pnl_usd": 102.6,
      "equity_usd": 10102.6
    }
  ],
  "summary": {
    "total_realized_usd": 120.5,
    "total_unrealized_usd": -15.3,
    "total_fees_usd": 2.1,
    "total_funding_usd": -0.5,
    "net_pnl_usd": 102.6
  },
  "diagnostics": {
    "data_source": "hyperliquid_api",
    "last_api_call": "2025-03-13T12:00:00.000Z",
    "trades_found": 5,
    "funding_records": 3,
    "notes": "PnL calculated using daily close prices."
  }
}
```

---

### 3. Health Check

**`GET /health`**

```json
{
  "status": "ok",
  "timestamp": "...",
  "version": "1.0.0",
  "ai_provider": "mock"
}
```

---

## 🧪 Running Tests

```bash
# Run all tests
npm test

# Run with coverage report
npm run test:coverage
```

Tests cover:

- AI response parsing (valid JSON, markdown stripping, field validation)
- Prompt building
- Wallet address validation
- All API input validation (bad dates, bad currencies, etc.)
- 404 handler

---

## 🗂 Postman Collection Setup

1. Open Postman → **Import** → **Raw text**
2. Paste this JSON:

```json
{
  "info": {
    "name": "Token Analytics API",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "Health Check",
      "request": { "method": "GET", "url": "http://localhost:3000/health" }
    },
    {
      "name": "Token Insight - Bitcoin",
      "request": {
        "method": "POST",
        "url": "http://localhost:3000/api/token/bitcoin/insight",
        "header": [{ "key": "Content-Type", "value": "application/json" }],
        "body": {
          "mode": "raw",
          "raw": "{\"vs_currency\": \"usd\", \"history_days\": 30}"
        }
      }
    },
    {
      "name": "Token Insight - Ethereum",
      "request": {
        "method": "POST",
        "url": "http://localhost:3000/api/token/ethereum/insight",
        "header": [{ "key": "Content-Type", "value": "application/json" }],
        "body": {
          "mode": "raw",
          "raw": "{\"vs_currency\": \"usd\", \"history_days\": 7}"
        }
      }
    },
    {
      "name": "HyperLiquid PnL",
      "request": {
        "method": "GET",
        "url": {
          "raw": "http://localhost:3000/api/hyperliquid/0xYOUR_WALLET_HERE/pnl?start=2025-01-01&end=2025-01-07",
          "query": [
            { "key": "start", "value": "2025-01-01" },
            { "key": "end", "value": "2025-01-07" }
          ]
        }
      }
    }
  ]
}
```

---
