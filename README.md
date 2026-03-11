# AI-Powered Customer Service Assistant

Real-time AI copilot for customer service agents. Listens to live calls, detects topic shifts, and proactively surfaces relevant knowledge base articles and customer records alongside suggested responses.

## How the AI-powered Feature Works

1. **Transcription**: Twilio streams raw audio to the backend via WebSocket. Audio is forwarded to Deepgram's streaming API which returns real-time transcript segments with speaker labels (agent vs customer).

2. **Topic detection**: Every 6 final transcript segments, the last 20 utterances are sent to Claude with a prompt asking whether the conversation topic has meaningfully shifted. If yes, Claude returns the new topics and entities.

3. **Parallel lookups**: On topic shift, two searches run in parallel:
   - Vector similarity search in the knowledge base (using the detected topics/entities as the query)
   - Customer transaction lookup filtered by the mentioned entities

4. **Synthesis**: Both result sets + the recent transcript are sent to Claude, which generates up to 3 info cards and a suggested response for the agent.

5. **Post-call summary**: When the call ends, the full transcript is sent to Claude to generate a structured summary that is persisted to the database and displayed to the agent.

## Architecture

```
Twilio Voice → Media Streams (WebSocket) → Deepgram STT → Topic Detector (Claude)
   → pgvector knowledge search + Customer DB query → Claude synthesis
   → Socket.io → Agent UI (React)
```

## Prerequisites

- Node.js 20+
- Docker + Docker Compose
- [Twilio account](https://twilio.com) with a phone number
- [Deepgram account](https://deepgram.com) (free tier available)
- [Anthropic API key](https://console.anthropic.com)
- [OpenAI API key](https://platform.openai.com) (for embeddings only)
- [ngrok](https://ngrok.com) (to expose localhost to Twilio in development)

## Quick Start

### 1. Configure environment

```bash
cp backend/.env.example backend/.env
# Fill in all API keys in backend/.env
```

### 2. Start infrastructure (Postgres + Redis)

```bash
docker compose up postgres redis -d
```

### 3. Install & run the backend

```bash
cd backend
npm install
npm run dev
```

### 4. Expose backend to Twilio (dev only)

```bash
ngrok http 3001
# Copy the https URL into backend/.env as PUBLIC_URL
```

### 5. Configure Twilio

In your [Twilio Console](https://console.twilio.com), set your phone number's voice webhook to:
```
POST https://<your-ngrok-url>.ngrok.io/webhooks/voice
```
And the status callback to:
```
POST https://<your-ngrok-url>.ngrok.io/webhooks/voice/status
```

### 6. Start the frontend (agent UI)

```bash
cd frontend
npm install
npm run dev
# Open http://localhost:5173
```

### 7. Start the admin panel

```bash
cd admin
npm install
npm run dev
# Open http://localhost:5174
```

### 8. Upload knowledge base documents

Open `http://localhost:5174` and upload your company's product, service, and policy documents (PDF, DOCX, or TXT).

### 9. Make a test call

Call your Twilio number. In the agent UI at `http://localhost:5173`, enter the CallSid (visible in Twilio console or your backend logs) and click **Join Call**. The transcript and AI insights will appear in real time.

## Project Structure

```
customer-service-ai/
├── backend/               Node.js + Express + Socket.io
│   └── src/
│       ├── config/        env, DB pool, Redis client
│       ├── telephony/     Twilio webhooks + Media Streams handler
│       ├── transcription/ Deepgram streaming client
│       ├── ai/            Topic shift detector + Claude synthesis
│       ├── knowledge/     Document parsing, chunking, embeddings, vector search
│       ├── customer/      Customer DB adapter
│       ├── sessions/      Redis-backed call session store
│       ├── websocket/     Socket.io server
│       └── routes/        REST API (customers, knowledge base)
├── frontend/              Agent UI (React + Vite)
├── admin/                 Knowledge base admin (React + Vite)
└── docker-compose.yml
```

## Key Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `REDIS_URL` | Redis connection string |
| `TWILIO_ACCOUNT_SID` | Twilio account SID |
| `TWILIO_AUTH_TOKEN` | Twilio auth token |
| `DEEPGRAM_API_KEY` | Deepgram API key |
| `ANTHROPIC_API_KEY` | Anthropic (Claude) API key |
| `OPENAI_API_KEY` | OpenAI API key (embeddings only) |
| `PUBLIC_URL` | Public HTTPS URL of the backend (ngrok URL in dev) |

## System Diagram

```mermaid
flowchart TD
    subgraph ADMIN["Admin Panel (localhost:5174)"]
        AU[Upload Document\nPDF / DOCX / TXT]
        AL[View / Delete\nIndexed Docs]
    end

    subgraph FRONTEND["Agent UI (localhost:5173)"]
        FJ[Join Call by CallSid]
        FT[Live Transcript Panel]
        FP[Customer Profile Panel]
        FI[Proactive Info Cards]
        FS[Suggested Response]
        FE[Post-Call Summary Overlay]
    end

    subgraph BACKEND["Backend (localhost:3001)"]
        direction TB
        BW[Twilio Webhook\nPOST /webhooks/voice]
        BS[Call Status Webhook\nPOST /webhooks/voice/status]
        BM[Media Streams\nWebSocket /media-stream]
        BSession[Redis\nCall Session Store]
        BSock[Socket.io Server]
        BDG[Deepgram\nStreaming Client]
        BTD[Topic Shift\nDetector]
        BCL[Claude\nSynthesis]
        BCA[Customer\nAdapter]
        BKS[Vector\nSearch]
    end

    subgraph EXTERNAL["External Services"]
        TW[Twilio\nVoice + Media Streams]
        DG[Deepgram\nSpeech-to-Text API]
        AN[Anthropic\nClaude API]
        OA[OpenAI\nEmbeddings API]
    end

    subgraph DATA["Data Layer"]
        PG[(Postgres\n+ pgvector)]
        RD[(Redis)]
    end

    subgraph CALL["Live Call"]
        CU[Customer Phone]
        AG[Agent Phone]
    end

    %% Admin flows
    AU -->|POST /api/knowledge/upload| BACKEND
    BACKEND -->|parse + chunk + embed| OA
    OA -->|embeddings| BACKEND
    BACKEND -->|store chunks + vectors| PG
    AL -->|GET /api/knowledge| BACKEND
    BACKEND -->|list documents| AL

    %% Call initiation
    CU -->|calls| TW
    AG -->|answers| TW
    TW -->|POST /webhooks/voice| BW
    BW -->|create session| RD
    BW -->|lookup by phone| PG
    PG -->|customer record| BW
    BW -->|TwiML response\nfork audio| TW
    TW -->|WS /media-stream\nraw audio| BM

    %% Transcription pipeline
    BM -->|forward audio| BDG
    BDG -->|stream audio| DG
    DG -->|transcript segments| BDG
    BDG -->|append to session| RD
    BDG -->|emit transcript:segment| BSock

    %% Topic detection + AI
    BDG -->|every 6 segments| BTD
    BTD -->|sliding window\nprompt| AN
    AN -->|shifted + topics\n+ entities| BTD
    BTD -->|embed query| OA
    OA -->|query vector| BTD
    BTD -->|cosine search| PG
    PG -->|top-K chunks| BTD
    BTD -->|entity filter| BCA
    BCA -->|transaction query| PG
    PG -->|matching records| BCA
    BTD -->|KB results +\ncustomer records| BCL
    BCL -->|synthesis prompt| AN
    AN -->|infoCards +\nsuggestedResponse| BCL
    BCL -->|emit ai:update| BSock

    %% Post-call
    TW -->|POST /webhooks/voice/status\nCallStatus=completed| BS
    BS -->|full transcript| AN
    AN -->|structured summary| BS
    BS -->|INSERT interaction_history| PG
    BS -->|emit call:ended| BSock

    %% Socket.io → Agent UI
    BSock -->|transcript:segment| FT
    BSock -->|customer:loaded| FP
    BSock -->|ai:update| FI
    BSock -->|ai:update| FS
    BSock -->|call:ended| FE

    %% Agent manual search
    FP -->|GET /api/customers/search| BACKEND
    BACKEND -->|search results| FP
    FJ -->|socket emit call:join| BSock
```

