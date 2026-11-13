# Lottery Game — Backend

Node.js + Express + Socket.io + MongoDB API for the real-time lottery game.

## Setup
```bash
cp .env.example .env
npm install
npm run dev      # nodemon
# or
npm start
```

## Environment
| Var | Default | Notes |
| --- | --- | --- |
| `PORT` | 5000 | HTTP/Socket.io port |
| `MONGODB_URI` | `mongodb://localhost:27017/lottery-game` | Mongo connection |
| `GAME_INTERVAL_HOURS` | 168 | Round duration (1 week) |
| `GAME_INTERVAL_MINUTES` | 0 | Round duration (added to hours) |
| `NUMBER_COUNT` | 50 | Numbers in the grid |
| `NUMBER_PRICE` | 1 | Cost per ticket |
| `ONE_NUMBER_PER_USER` | true | Limit each player to one number per round (`true`/`false`) |
| `WALLET_API_BASE_URL` | — | Leave empty for in-memory mock wallet |
| `WALLET_API_KEY` | — | Bearer token |
| `WALLET_BALANCE_PATH` | `/wallet/balance` | Override per provider |
| `WALLET_DEBIT_PATH` | `/wallet/debit` | |
| `WALLET_CREDIT_PATH` | `/wallet/credit` | |
| `FRONTEND_URL` | `http://localhost:5173` | Used to build join links |
| `SOCKET_IO_CORS_ORIGIN` | `http://localhost:5173` | CORS for Socket.io and REST |
| `PURCHASE_RATE_LIMIT_WINDOW_MS` | 10000 | Rate-limit window |
| `PURCHASE_RATE_LIMIT_MAX` | 15 | Requests per window |

## REST Endpoints
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check |
| `POST` | `/api/createRoomV2` | Create room/session, return join links |
| `POST` | `/api/game/end-round` | Operator: draw the current round now and start a new one (`X-Admin-Key`) |
| `GET` | `/api/game/current?gameSessionUuid=...` | Snapshot of a session |
| `POST` | `/api/game/purchase` | Buy a number (rate-limited) |
| `GET` | `/api/wallet/balance?uuid=...` | Proxy to external wallet API |
| `GET` | `/api/game/history?gameSessionUuid=...&limit=20` | Past rounds |

### `POST /api/createRoomV2`
Idempotent on `gameSessionUuid`. Calling it again with the same session ID merges new players into the existing session (deduplicated by player `uuid`) instead of erroring — that's how more users get added to an in-flight room. Players sharing one `gameSessionUuid` always join the same Socket.io room.

Request:
```json
{
  "room": { "name": "MyRoom43421", "gameSessionUuid": "cxcsvx" },
  "players": [
    { "name": "Player 1", "uuid": "session_id_1", "profileImage": "https://...", "ready": "true" }
  ]
}
```
Response:
```json
{
  "status": false,
  "message": "success (room created)",
  "payload": {
    "gameSessionUuid": "cxcsvx",
    "gameStateId": "69ecbbe03a061f3cd3ae3fda",
    "name": "MyRoom43421",
    "createDate": "2026-04-25T13:04:32.709Z",
    "links": ["http://localhost:5173/?uuid=session_id_1&gameSessionUuid=cxcsvx"]
  }
}
```

## Socket.io
Each session has its own room: `game_session_{gameSessionUuid}`.

### Client → Server
| Event | Payload | Description |
| --- | --- | --- |
| `session:join` | `{ uuid, gameSessionUuid, name?, profileImage? }` | Join the session room. ack with current snapshot. |
| `purchase:request` | `{ uuid, gameSessionUuid, number }` | Buy a number. |

### Server → Client
| Event | Description |
| --- | --- |
| `session:joined` | Confirms join, sends initial state |
| `session:not_found` | Invalid session credentials |
| `game:update` | Broadcast on each purchase (full public state) |
| `game:timer` | 1Hz countdown for the room |
| `game:winner` | Winner announcement |
| `game:reset` | Snapshot of the freshly started next round |
| `purchase:success` / `purchase:error` | Direct response to the buyer |
| `connection:count` | Live online count for the room |
| `player:joined` / `player:left` | Roster changes |

## Game Logic
- Timer starts on **first** purchase of a round (`timerStarted = true`)
- `pickWinnerAndComplete()` runs at the deadline:
  1. Picks a random entry from `purchasedNumbers`
  2. Credits the pool to the winner via wallet API
  3. Writes a `GameHistory` record
  4. Marks the current `GameState` complete and creates a fresh one
  5. Broadcasts `game:winner`, then `game:reset` 5s later
- On boot, `rehydrateTimers()` picks up any active rounds and re-arms timers/tickers, so a server restart never loses a round.

## Race-Condition Safety
- `NumberPurchase` has a unique compound index `(gameSessionUuid, roundId, number)`. The wallet is debited first, then the unique insert is attempted. If the insert fails, the wallet is credited back as a rollback.

## File Structure
```
src/
├── config/         # env + Mongo connection
├── models/         # Mongoose schemas
├── routes/         # Express routes
├── controllers/    # REST handlers
├── services/       # gameService, walletService (business logic)
├── sockets/        # Socket.io server
├── middleware/     # error + async wrappers
└── server.js       # boot
```

### `POST /api/game/end-round`

Settles the current round immediately — draws a winner from the sold numbers and
pays out exactly as when the timer runs out — then starts a fresh round with a full
timer. Connected players get the usual `game:winner` and, 5s later, `game:reset`.

Requires the header `X-Admin-Key` matching the server's `ADMIN_API_KEY` env var
(returns 503 while that is unset). Body is optional:

```json
{ "gameSessionUuid": "…" }
```

Without `gameSessionUuid`, the most recently created active round is ended.

```bash
curl -X POST https://<backend>/api/game/end-round \
  -H "X-Admin-Key: $ADMIN_API_KEY" -H "Content-Type: application/json" \
  -d '{"gameSessionUuid":"<uuid>"}'
```
