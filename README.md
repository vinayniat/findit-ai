# FindIt AI – The Lost & Found Detective

> **"Lost Something? Let AI Find It."**

An AI-powered Lost & Found platform built for **PromptWars × NIAT Aurora**, combining Google Gemini Vision (`gemini-4-hydrogen`), multimodal embeddings (`gemini-embedding-2`), a configurable 6-signal weighted matching engine, a deterministic 4-agent collaboration pipeline, private ownership verification vaults, and admin-governed recovery handoffs.

## Architecture Overview

- **Frontend (`client/`)**: React 19, Vite, Tailwind CSS v4, Framer Motion, Lucide React, Recharts, Firebase Web SDK.
- **Backend (`server/`)**: Node.js, Express.js, Mongoose (MongoDB Atlas + automatic local in-memory MongoDB fallback for development/testing), `@google/genai`, Firebase Admin SDK, Multer v2 (magic-byte + MIME + size validation), Helmet, Rate Limiting.
- **4 Specialized AI Agents**:
  1. **Agent 1 (`Image Detective`)**: Analyzes uploaded images with Gemini Vision & extracts factual visible attributes + multimodal embeddings without hallucination.
  2. **Agent 2 (`Matching Detective`)**: Evaluates 6 weighted parameters (`30%` Image, `25%` Description, `15%` Category, `15%` Location, `10%` Timestamp, `5%` Distinctive Characteristics) and explains similarities & conflicts.
  3. **Agent 3 (`Ownership Verification Agent`)**: Generates 3–5 zero-leak questions from the Found Item's Private Verification Vault and audits claimant answers. Never unilaterally approves ownership.
  4. **Agent 4 (`Recovery Coordinator`)**: Orchestrates notifications, recovery records, escalation to administrators, and deterministic `AgentLogs`.

## Local Development

```bash
# 1. Install dependencies (root, server, client)
npm install
npm --prefix server install
npm --prefix client install

# 2. Optional: Copy .env.example to .env and configure MongoDB Atlas, Gemini API, and Firebase
cp .env.example .env

# 3. Start both API (port 8080) and Vite Web UI (port 5173)
npm run dev
```

In development without external credentials, the app transparently runs in **Dev Fallback Mode** (in-memory MongoDB seeded with realistic demo campus data, local JWT auth, and clearly labelled deterministic heuristic fallbacks for Gemini).

## Running Tests

```bash
npm test
```

## Production & Cloud Run

See [DEPLOYMENT.md](./DEPLOYMENT.md) for full `Dockerfile`, Secret Manager, and Google Cloud Run deployment instructions.
