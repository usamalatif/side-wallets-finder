# ShadowTrack — Developer Specification
> KOL Wallet Intelligence Platform | Solana Mainnet | v1.0 MVP

---

## 1. Project Overview

Build a full-stack web application that automatically discovers, maps, and monitors the side wallets used by Solana KOLs (Key Opinion Leaders) for insider trading. KOLs routinely create fresh wallets to accumulate early positions before pumping tokens with their main wallets. ShadowTrack automates the detection of this behavior in real-time.

**Core value prop:** Replace 4 manual hours of wallet detective work with a 30-second automated alert.

---

## 2. Third-Party APIs & Services

### 🔴 Critical (MVP cannot work without these)

#### Helius
- **Purpose:** Solana RPC provider + real-time transaction webhooks
- **Docs:** https://docs.helius.dev
- **Key features to use:**
  - Enhanced Transactions API — parsed, human-readable transaction data
  - Webhooks — subscribe to wallet addresses, receive POST on every transaction
  - `getAssetsByOwner` — get all tokens held by a wallet
- **Plan:** Growth ($99/mo) — needed for webhook support
- **Env var:** `HELIUS_API_KEY`, `HELIUS_WEBHOOK_SECRET`
- **Example webhook subscription:**
```javascript
POST https://api.helius.xyz/v0/webhooks
{
  "webhookURL": "https://yourapp.com/api/webhooks/helius",
  "transactionTypes": ["ANY"],
  "accountAddresses": ["<wallet_address>"],
  "webhookType": "enhanced"
}
```

#### Birdeye
- **Purpose:** Token price, market cap, volume data for enriching trade alerts
- **Docs:** https://docs.birdeye.so
- **Key endpoints:**
  - `GET /defi/price?address=<token_mint>` — current token price
  - `GET /defi/token_overview?address=<token_mint>` — full token metadata
- **Plan:** Free tier sufficient for MVP
- **Env var:** `BIRDEYE_API_KEY`

#### Jupiter
- **Purpose:** Decode swap transactions accurately on Solana
- **Docs:** https://station.jup.ag/docs
- **Key use:** Parse which token was bought/sold and at what price from raw swap txns
- **API:** `GET https://price.jup.ag/v6/price?ids=<token_mint>`
- **Cost:** Free
- **Env var:** None required for price API

#### Helio (Recommended — Primary Payment Processor)
- **Purpose:** Solana-native subscription billing — accepts SOL, USDC, USDT
- **Docs:** https://docs.hel.io
- **Why Helio:** Purpose-built for Solana subscriptions. Handles recurring payments natively on-chain, no custodial risk, instant settlement, webhook notifications on payment events
- **Key features:**
  - Recurring subscription links per tier (create once in dashboard, embed in app)
  - Webhook on `PAYMENT_SUCCESS` / `PAYMENT_FAILED` / `SUBSCRIPTION_CANCELLED`
  - Accepts: SOL, USDC, USDT, BONK, and 100+ SPL tokens
  - No KYC required for users
- **Flow:**
  1. Create subscription plan per tier in Helio dashboard
  2. User clicks Subscribe → redirected to Helio checkout
  3. Helio webhook fires on payment → your server activates/renews tier
  4. Helio handles recurring billing automatically each period
- **Env vars:** `HELIO_API_KEY`, `HELIO_WEBHOOK_SECRET`, `HELIO_PLAN_ID_PRO`, `HELIO_PLAN_ID_ELITE`, `HELIO_PLAN_ID_FUND`

#### Sphere (Alternative — If Helio doesn't fit)
- **Purpose:** Solana payments + subscriptions, USDC-first
- **Docs:** https://docs.spherepay.co
- **Accepts:** USDC, SOL
- **Env vars:** `SPHERE_API_KEY`, `SPHERE_WEBHOOK_SECRET`

#### Pricing in Crypto (Recommended)
| Tier | USD Equiv | Accepted Tokens |
|------|-----------|----------------|
| Pro | $29/mo | USDC, USDT, SOL |
| Elite | $99/mo | USDC, USDT, SOL |
| Fund | $299/mo | USDC, USDT, SOL |

> **Note:** For SOL pricing, recalculate SOL equivalent weekly based on spot price to keep USD value stable. Helio handles this automatically.

---

### 🟡 Important (Full feature set)

#### DexScreener
- **Purpose:** Token pair data, DEX liquidity, price charts
- **Docs:** https://docs.dexscreener.com
- **Key endpoint:** `GET https://api.dexscreener.com/latest/dex/tokens/<token_address>`
- **Cost:** Free, no API key required
- **Use for:** Enriching trade alerts with token context (liquidity, 24h volume, price change)

#### Solscan
- **Purpose:** Fallback for transaction history, token holder data
- **Docs:** https://pro-api.solscan.io/pro-api-docs
- **Key endpoints:**
  - `GET /account/transactions` — paginated transaction history
  - `GET /token/holders` — top holders of a token (for supply analysis)
- **Plan:** Free tier (3 req/s) sufficient for background scanning
- **Env var:** `SOLSCAN_API_KEY`

#### Telegram Bot API
- **Purpose:** Push alerts + lightweight bot commands
- **Library:** `telegraf` npm package (v4)
- **Docs:** https://telegraf.js.org
- **Setup:** Create bot via @BotFather on Telegram → get token
- **Env var:** `TELEGRAM_BOT_TOKEN`

---

### 🟢 Optional (V2+)

#### Twitter/X API
- **Purpose:** Link KOL Twitter handles to wallet addresses, pull social context
- **Docs:** https://developer.twitter.com/en/docs
- **Plan:** Basic ($100/mo) — defer to V2
- **Env var:** `TWITTER_BEARER_TOKEN`

---

## 3. Tech Stack

### Backend
| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 20 LTS |
| Framework | Express.js |
| Job Queues | BullMQ |
| Solana SDK | @solana/web3.js |
| Graph Processing | Graphology |
| ORM | Prisma |
| Auth | JWT (jsonwebtoken) |

### Frontend
| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Styling | TailwindCSS |
| Graph Viz | Cytoscape.js |
| Charts | Recharts |
| Auth | NextAuth.js |
| State | Zustand |
| Real-time | Socket.io client |

### Infrastructure
| Service | Provider |
|---------|---------|
| Database | PostgreSQL 16 (Railway) |
| Cache/Queue | Upstash Redis |
| API Hosting | Railway |
| Frontend | Vercel |
| Monitoring | Sentry |

---

## 4. Environment Variables (Complete List)

```env
# App
NODE_ENV=production
APP_URL=https://shadowtrack.app
JWT_SECRET=

# Database
DATABASE_URL=postgresql://...
REDIS_URL=redis://...

# Solana / Helius
HELIUS_API_KEY=
HELIUS_RPC_URL=https://mainnet.helius-rpc.com/?api-key=
HELIUS_WEBHOOK_SECRET=

# Birdeye
BIRDEYE_API_KEY=

# Solscan
SOLSCAN_API_KEY=

# Payments
# Helio (Solana Payments)
HELIO_API_KEY=
HELIO_WEBHOOK_SECRET=
HELIO_PLAN_ID_PRO=
HELIO_PLAN_ID_ELITE=
HELIO_PLAN_ID_FUND=

# Telegram
TELEGRAM_BOT_TOKEN=

# Optional V2
TWITTER_BEARER_TOKEN=
```

---

## 5. Database Schema (Prisma)

```prisma
model KOL {
  id              String    @id @default(cuid())
  name            String
  twitterHandle   String?
  verified        Boolean   @default(false)
  wallets         Wallet[]
  createdAt       DateTime  @default(now())
}

model Wallet {
  address         String    @id
  kolId           String?
  kol             KOL?      @relation(fields: [kolId], references: [id])
  type            WalletType @default(UNKNOWN)
  confidenceScore Float     @default(0)
  discoveryMethod String?   // sol_out | bundle | supply | graph
  firstSeen       DateTime  @default(now())
  lastActive      DateTime?
  solBalance      Float     @default(0)
  outEdges        WalletEdge[] @relation("FromWallet")
  inEdges         WalletEdge[] @relation("ToWallet")
  transactions    Transaction[]
}

enum WalletType {
  MAIN
  SIDE
  FRESH
  UNKNOWN
}

model WalletEdge {
  id                  String   @id @default(cuid())
  fromAddress         String
  toAddress           String
  from                Wallet   @relation("FromWallet", fields: [fromAddress], references: [address])
  to                  Wallet   @relation("ToWallet", fields: [toAddress], references: [address])
  relationshipType    String   // funded | supply_transfer | bundle_co-buy
  totalSolTransferred Float    @default(0)
  totalTransfers      Int      @default(0)
  firstTransferAt     DateTime @default(now())
}

model Transaction {
  signature       String   @id
  walletAddress   String
  wallet          Wallet   @relation(fields: [walletAddress], references: [address])
  type            String   // swap | transfer | bundle_buy
  tokenMint       String?
  amountSol       Float?
  amountTokens    Float?
  timestamp       DateTime
  block           BigInt
}

model Bundle {
  id              String   @id @default(cuid())
  tokenMint       String
  detectedAt      DateTime @default(now())
  walletAddresses String[]
  blockStart      BigInt
  blockEnd        BigInt
  confidenceScore Float
}

model User {
  id              String        @id @default(cuid())
  email           String?       @unique
  telegramChatId  String?       @unique
  helioCustomerId  String?
  tier            SubscriptionTier @default(FREE)
  alertConfigs    AlertConfig[]
  createdAt       DateTime      @default(now())
}

enum SubscriptionTier {
  FREE
  PRO
  ELITE
  FUND
}

model AlertConfig {
  id              String   @id @default(cuid())
  userId          String
  user            User     @relation(fields: [userId], references: [id])
  kolId           String?
  walletAddress   String?
  minSolThreshold Float    @default(0.1)
  alertTypes      String[] // new_side_wallet | trade | bundle
  active          Boolean  @default(true)
  createdAt       DateTime @default(now())
}
```

---

## 6. Core Detection Logic

### 6.1 SOL-Out Detection (Method 1 — Highest Priority)
```
When a webhook fires for a known KOL wallet:
1. Parse transaction for native SOL transfers (type = "TRANSFER")
2. If outgoing SOL transfer found:
   a. Fetch recipient wallet transaction count from Helius
   b. If recipient has < 10 prior transactions → mark as FRESH, queue for deep scan
   c. If recipient has 10-100 transactions → add to wallet graph, score confidence
3. Store edge: KOL_WALLET → RECIPIENT with type "funded"
4. If confidence > 70 → trigger alert pipeline
```

### 6.2 Bundle Detection (Method 2)
```
On every new token buy transaction:
1. Get block number of the transaction
2. Query all transactions in blocks [N-1, N, N+1] for the same token mint
3. If 3+ unique wallets bought the same token in that block window:
   a. Create Bundle record with all wallet addresses
   b. For each wallet in bundle, check if any are known KOL wallets
   c. If yes → all other wallets in bundle are probable sides
   d. Score each wallet based on: trade size similarity, timing, SOL source
4. Store all wallets as edges to each other (bundle co-buy relationship)
```

### 6.3 Supply Graph Analysis (Method 3 — V2)
```
On token launch detection:
1. Fetch top 50 holders of new token from Solscan
2. For each holder, check if they received tokens directly from deployer wallet
3. Map token distribution graph: DEPLOYER → HOLDERS
4. Cross-reference holders with known KOL wallets
5. All wallets receiving supply from same deployer as a known KOL → probable sides
```

### 6.4 Confidence Scoring
```
Score = (
  (funded_by_known_kol ? 35 : 0) +
  (bundle_co_occurrence ? 25 : 0) +
  (behavioral_similarity_score * 0.20) +
  (common_funder ? 12 : 0) +
  (supply_receipt ? 8 : 0)
)

behavioral_similarity_score (0-100):
  - Trade size within 20% of known KOL average → +40
  - Active during same hours as known KOL → +30
  - Holds same tokens as known KOL → +30
```

---

## 7. API Routes

### Webhooks
```
POST /api/webhooks/helius          — Receive Helius transaction events
POST /api/webhooks/helio           — Receive Helio subscription events
```

### KOLs
```
GET  /api/kols                     — List all KOLs (paginated)
GET  /api/kols/:id                 — Get KOL with all wallets
GET  /api/kols/:id/wallets         — Get all wallets with confidence scores
GET  /api/kols/:id/activity        — Recent activity across all wallets
POST /api/kols                     — Submit new KOL (admin or community)
```

### Wallets
```
GET  /api/wallets/:address         — Get wallet details + confidence score
GET  /api/wallets/:address/graph   — Wallet relationship graph (nodes + edges)
GET  /api/wallets/:address/txns    — Transaction history
POST /api/wallets/scan             — On-demand scan any address
```

### Feed & Bundles
```
GET  /api/feed                     — Live activity feed (SSE or polling)
GET  /api/bundles                  — Recent detected bundles
GET  /api/bundles/:id              — Bundle details with all wallets
```

### Alerts
```
GET  /api/alerts                   — Get user's alert configs
POST /api/alerts                   — Create alert config
PUT  /api/alerts/:id               — Update alert config
DELETE /api/alerts/:id             — Delete alert config
```

### Auth
```
POST /api/auth/register
POST /api/auth/login
POST /api/auth/telegram/link       — Link Telegram account to user
GET  /api/auth/me
```

---

## 8. WebSocket Events (Socket.io)

```javascript
// Server emits these events
socket.emit('wallet:new_side', {
  kolId: string,
  kolName: string,
  walletAddress: string,
  confidenceScore: number,
  discoveryMethod: string,
  timestamp: string
})

socket.emit('wallet:trade', {
  walletAddress: string,
  kolId: string,
  tokenMint: string,
  tokenSymbol: string,
  type: 'buy' | 'sell',
  amountSol: number,
  timestamp: string
})

socket.emit('bundle:detected', {
  bundleId: string,
  tokenMint: string,
  tokenSymbol: string,
  walletCount: number,
  knownKolsInvolved: string[],
  confidenceScore: number
})
```

---

## 9. Telegram Bot Commands

```
/start          — Welcome message + connect account prompt
/connect        — Generate one-time link to connect dashboard account
/track <handle> — Track all wallets for a KOL (e.g. /track gake)
/untrack <handle> — Stop tracking
/wallets <handle> — List all known wallets for a KOL
/scan <address> — On-demand wallet scan
/feed           — Last 10 activity events
/alerts         — Manage alert configs
/setalert <handle> <minSOL> — Set alert (e.g. /setalert gake 0.5)
/status         — Subscription tier + usage stats
/help           — Command list
```

### Alert Message Format
```
🚨 *NEW SIDE WALLET DETECTED*
━━━━━━━━━━━━━━━━━━━━━━━━
*KOL:* @{handle} ✅
*Wallet:* `{short_address}`
*Confidence:* {score}% | {method}

💰 *First trade:* ${symbol} | {sol_amount} SOL
🕐 *Wallet age:* {age}

[View Wallet](https://shadowtrack.app/wallet/{address}) | [View Graph](https://shadowtrack.app/graph/{address})
```

---

## 10. Subscription Tiers & Limits

| Feature | Free | Pro ($29/mo) | Elite ($99/mo) | Fund ($299/mo) |
|---------|------|-------------|----------------|----------------|
| KOLs tracked | 5 | 50 | Unlimited | Unlimited |
| Alert delay | 15 min | Real-time | Real-time | Real-time |
| Wallet graph | No | Yes | Yes | Yes |
| Bundle detector | No | No | Yes | Yes |
| API access | No | No | Yes | Yes |
| On-demand scans/day | 3 | 50 | Unlimited | Unlimited |

---

## 11. Folder Structure

```
shadowtrack/
├── apps/
│   ├── api/                    # Express.js backend
│   │   ├── src/
│   │   │   ├── routes/         # API route handlers
│   │   │   ├── services/
│   │   │   │   ├── helius.js   # Helius RPC + webhook management
│   │   │   │   ├── detection/
│   │   │   │   │   ├── sol-out.js
│   │   │   │   │   ├── bundle.js
│   │   │   │   │   ├── supply.js
│   │   │   │   │   └── scorer.js
│   │   │   │   ├── alerts.js   # Alert dispatch
│   │   │   │   └── telegram.js # Telegraf bot
│   │   │   ├── workers/        # BullMQ workers
│   │   │   │   ├── wallet-scanner.js
│   │   │   │   ├── bundle-detector.js
│   │   │   │   └── alert-dispatcher.js
│   │   │   ├── middleware/     # Auth, rate limit
│   │   │   └── lib/
│   │   │       ├── prisma.js
│   │   │       ├── redis.js
│   │   │       └── graph.js    # Graphology instance
│   │   └── prisma/
│   │       └── schema.prisma
│   └── web/                    # Next.js frontend
│       ├── app/
│       │   ├── page.tsx        # Dashboard home
│       │   ├── kols/           # KOL directory
│       │   ├── wallet/[addr]/  # Wallet detail + graph
│       │   ├── feed/           # Live feed
│       │   ├── bundles/        # Bundle detector
│       │   └── alerts/         # Alert management
│       └── components/
│           ├── WalletGraph.tsx # Cytoscape.js component
│           ├── LiveFeed.tsx
│           └── AlertConfig.tsx
└── packages/
    └── shared/                 # Shared types
```

---

## 12. MVP Build Order

Build in this exact sequence to ship fastest:

1. **Database setup** — PostgreSQL on Railway + Prisma schema + migrations
2. **Helius integration** — RPC connection + webhook registration for 10 seed KOL wallets
3. **SOL-out detection worker** — Core detection pipeline, store results in DB
4. **Bundle detection worker** — Second detection pipeline
5. **REST API** — KOLs, Wallets, Feed endpoints
6. **Telegram bot** — /track, /wallets, /setalert, alert dispatch
7. **Basic web dashboard** — KOL list, wallet list, live feed (no graph yet)
8. **Auth + Helio** — User accounts + on-chain subscription gating
9. **Wallet graph UI** — Cytoscape.js visualization
10. **Confidence scoring** — ML scoring on top of existing signals

---

## 13. Key Notes for Developer

- **Never store private keys.** This is a read-only intelligence tool. No signing, no execution.
- **Helius webhooks are the source of truth** for real-time events. Do not poll — use webhooks.
- **Wallet address is the primary key** for the Wallet table. Solana addresses are unique and stable.
- **BullMQ jobs must be idempotent** — the same transaction may arrive twice via webhook. Use transaction signature as deduplication key.
- **Rate limits:** Helius Growth = 10M credits/mo. Each `getTransaction` call = ~1 credit. Budget carefully for deep scanning jobs.
- **Birdeye free tier = 1000 req/day.** Cache token prices in Redis with 60s TTL to stay within limits.
- **DexScreener is free and has no API key** — use it generously for token enrichment.
- **Confidence scores should be recalculated** whenever new evidence is added to a wallet (new edge, new transaction, new bundle membership).
