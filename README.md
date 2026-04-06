# Virtual Cosmos

A 2D multiplayer space where **proximity drives chat**: when two travelers move within a shared radius, they automatically join the same Socket.IO room and can message; moving apart tears the link and hides the chat UI.

**Stack:** React (Vite), PixiJS, Tailwind CSS · Node.js (Express), Socket.IO, MongoDB.

## Prerequisites

- Node.js 18+
- MongoDB (local or Atlas). Quick local option:

```bash
docker compose up -d
```

## Setup

## GitHub / deployment-ready mode (recommended)

This repo is set up as an **npm workspaces** monorepo:

```bash
npm run install:all
```

For deployment, build the client and run the server in production mode. The server will **serve `client/dist`**.

```bash
npm run build
set NODE_ENV=production
npm start
```

### 1. Server

```bash
cd server
cp .env.example .env
npm install
```

Edit `.env` if needed (`MONGODB_URI`, `PORT`, `CLIENT_ORIGIN`).

### 2. Client

```bash
cd client
npm install
```

Optional: create `client/.env` with `VITE_SOCKET_URL=http://localhost:3001` when you build the client and serve it separately from the API (production).

## Run (development)

**Terminal 1 — API + sockets**

```bash
cd server
npm run dev
```

**Terminal 2 — web app**

```bash
cd client
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Use two browser windows (or a normal window + incognito) to test proximity and chat.

Each tab gets its own identity via **sessionStorage** (not shared across tabs like `localStorage`), so two tabs in the same profile still count as two different travelers.

- **Move:** WASD or arrow keys  
- **Proximity:** dashed ring shows your chat range; overlap another traveler’s ring to connect  
- **Chat:** panel appears only while a pairwise link is active  

## Production build (client)

```bash
cd client
npm run build
```

Static output is in `client/dist/`. Point your host or CDN at that folder and set `VITE_SOCKET_URL` to your Socket.IO server URL when building.

## Deploy (single service)

Deploy the `server/` as the runtime command, but ensure the build step runs the client build first.

- **Build command**: `npm run install:all && npm run build`
- **Start command**: `npm start`
- **Environment**:
  - `NODE_ENV=production`
  - `MONGODB_URI=...`
  - `PORT=...` (platform usually sets this)
  - `CLIENT_ORIGIN` (optional in production; CORS is permissive when `NODE_ENV=production`)

## Project layout

| Path | Role |
|------|------|
| `client/` | Vite + React + PixiJS canvas, Tailwind UI |
| `server/` | Express HTTP + Socket.IO, proximity + chat rooms, Mongoose models |

## API / real-time behavior

- **REST:** `GET /health` — liveness and configured proximity radius  
- **Sockets:** `cosmos:join`, `move`, `chat:send`; events `cosmos:welcome`, `player:*`, `proximity:*`, `chat:message`  
- **MongoDB:** upserts user on join; saves last position on disconnect  

## Assignment checklist

- [x] 2D world (PixiJS), avatars, WASD / arrows  
- [x] Real-time positions via Socket.IO  
- [x] Distance-based connect / disconnect  
- [x] Chat only when in range; UI hides when apart  
- [x] Backend tracks `userId`, `(x, y)`, active pairwise links  

## Demo video

Record 2–5 minutes showing movement, two clients, proximity connect/disconnect, and chat. Submit per your course form.
