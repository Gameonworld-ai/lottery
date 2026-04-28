# Lottery Game

A real-time, multi-session lottery game. Players buy numbered tickets ($1 each, 1–50 by default); when the round timer expires, a random ticket holder wins the entire pool. All purchases, timers, and winner announcements are pushed live over Socket.io.

## Stack
- **Backend** — Node.js + Express + Socket.io + MongoDB (Mongoose)
- **Frontend** — React 18 + Vite + Socket.io-client + Framer Motion
- **Realtime** — Socket.io rooms (`game_session_{uuid}`), 1s timer broadcast
- **Wallet** — Pluggable external API (mocked when not configured)

## Project Layout
```
lottery-game/
├── backend/   # Express API + Socket.io server
├── frontend/  # React (Vite) client
└── README.md
```

## Quick Start

### 1. Prerequisites
- Node.js 18+
- MongoDB running locally (or a connection string)

### 2. Backend
```bash
cd backend
cp .env.example .env
# (edit .env if needed — defaults work for local MongoDB on port 27017)
npm install
npm run dev
```
Backend runs on `http://localhost:5000`.

### 3. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

### 4. Create a Room
```bash
curl -X POST http://localhost:5000/api/createRoomV2 \
  -H "Content-Type: application/json" \
  -d '{
    "room": { "name": "MyRoom43421", "gameSessionUuid": "cxcsvx" },
    "players": [
      { "name": "Player 1", "uuid": "session_id_1", "profileImage": "", "ready": "true" },
      { "name": "Player 2", "uuid": "session_id_2", "profileImage": "", "ready": "true" }
    ]
  }'
```
The response contains a `links` array — open one in a browser to join as that player. Open multiple links (in different browsers / private windows) to test real-time multi-player play.

**Adding more players to an existing session:** call `/api/createRoomV2` again with the **same** `gameSessionUuid` and the new players in the `players` array. The endpoint is idempotent on `gameSessionUuid` — existing players are kept, new ones are appended, and join links for every player in the room are returned. All players sharing the same `gameSessionUuid` end up in the same Socket.io room.

## Game Rules
- 50 numbers, $1 each (configurable)
- The round timer (default 2h) starts the moment the first number is purchased
- A purchased number is locked for everyone for the remainder of the round
- When the timer expires, a random ticket holder wins the **entire pool**
- The board automatically resets and a new round begins

## Multi-Session
Each `gameSessionUuid` is fully isolated:
- Independent number grid, pool, and timer
- Broadcasts only reach clients in `game_session_{gameSessionUuid}`
- Many sessions can run simultaneously without interference

## External Wallet API
The backend never lets the frontend call the wallet directly. Configure these in `backend/.env`:
```
WALLET_API_BASE_URL=https://your.wallet.api
WALLET_API_KEY=...
WALLET_BALANCE_PATH=/wallet/balance
WALLET_DEBIT_PATH=/wallet/debit
WALLET_CREDIT_PATH=/wallet/credit
```
Without these, an in-memory mock wallet is used (every player starts at $100). See `backend/src/services/walletService.js` for request shapes.

## Testing
- Health check: `GET http://localhost:5000/api/health`
- Current state: `GET http://localhost:5000/api/game/current?gameSessionUuid=cxcsvx`
- History: `GET http://localhost:5000/api/game/history?gameSessionUuid=cxcsvx`

## Production Notes
- Add a TLS reverse proxy (NGINX, Cloudflare, etc.) in front of the Node server
- Set `NODE_ENV=production` and tighten `SOCKET_IO_CORS_ORIGIN` / `FRONTEND_URL`
- The active timer is rehydrated from MongoDB on boot, so a restart resumes ongoing rounds
- Add Redis as a Socket.io adapter if running multiple Node instances
