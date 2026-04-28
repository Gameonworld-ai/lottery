# Lottery Game — Frontend

React + Vite + Socket.io-client. Modern, glassy UI with real-time updates and animated transitions.

## Setup
```bash
cp .env.example .env
npm install
npm run dev    # http://localhost:5173
npm run build
npm run preview
```

## Environment
| Var | Default | Notes |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:5000` | REST base (the client appends `/api`) |
| `VITE_SOCKET_URL` | `http://localhost:5000` | Socket.io endpoint |
| `VITE_APP_NAME` | `Lottery Game` | Shown in the topbar |

## Joining a Session
The app reads `uuid` and `gameSessionUuid` from the URL:
```
http://localhost:5173/?uuid=session_id_1&gameSessionUuid=cxcsvx
```
Players are pre-registered server-side via `POST /api/createRoomV2` (called by an external system, not the frontend). The `gameSessionUuid` is the room key — every player registered under the same `gameSessionUuid` lands in the same Socket.io room and shares the same number grid, timer, and prize pool.

If the URL is missing query params, a join screen lets the user paste their pre-registered `uuid` and `gameSessionUuid` manually.

## Real-time Behavior
- `useLotteryGame` hook owns the socket lifecycle, optimistic UI for purchases, and the local 1s timer tick that fills gaps between server pushes.
- A pending purchase shows a spinner on the tile until `purchase:success` or `purchase:error` arrives.
- On reconnect, Socket.io re-runs `session:join` and the server replies with a fresh snapshot, so the grid re-syncs automatically.

## File Structure
```
src/
├── components/   # TopBar, Hero, Sidebar, NumberGrid, PurchaseModal, WinnerModal, Toasts, JoinPrompt
├── hooks/        # useLotteryGame, useToasts
├── services/     # api.js, socket.js
├── utils/        # url + formatters
├── styles/       # global.css (design system)
├── App.jsx
└── main.jsx
```

## Design System
- Dark, neon-gradient theme with glassmorphism and subtle dot-grid background
- Number-tile states:
  - **Available** — neutral glass tile (hover lifts + gradient fill)
  - **Yours** — cyan→violet gradient (`.mine`)
  - **Taken** — red→orange gradient with ✕ marker (`.locked`)
- Hero stats use gradient text for prize pool and timer
- Winner modal includes confetti + bouncing trophy animation
- All colors and gradients are defined as CSS custom properties in `styles/global.css`, so the palette can be retuned in one place
