import "dotenv/config";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { v4 as uuidv4 } from "uuid";
import { connectDb } from "./db.js";
import { User } from "./models/User.js";
import {
  PROXIMITY_RADIUS,
  deletePlayer,
  getPlayerBySocketId,
  getPublicPlayers,
  refreshProximityAfterLeave,
  setPlayer,
  updatePositionAndDiffProximity,
} from "./gameState.js";

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/virtual-cosmos";

const PALETTE = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#f97316",
  "#14b8a6",
  "#22c55e",
  "#eab308",
  "#3b82f6",
];

function pickColor(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i) * (i + 1)) % PALETTE.length;
  return PALETTE[h];
}

const app = express();
const isProd = process.env.NODE_ENV === "production";
app.use(
  cors({
    origin: isProd ? true : CLIENT_ORIGIN,
    credentials: true,
  })
);
app.get("/health", (_req, res) => {
  res.json({ ok: true, proximityRadius: PROXIMITY_RADIUS });
});

// In production, serve the built client from ../client/dist
if (isProd) {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const clientDist = path.resolve(__dirname, "../../client/dist");
  app.use(express.static(clientDist));
  app.get("*", (req, res) => {
    // allow socket path and health to keep working
    if (req.path.startsWith("/socket.io") || req.path === "/health") return;
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: isProd ? true : CLIENT_ORIGIN, methods: ["GET", "POST"], credentials: true },
});

function emitProximityConnected(io, evt) {
  const { roomId, userIdA, userIdB, socketIdA, socketIdB } = evt;
  const sockA = io.sockets.sockets.get(socketIdA);
  const sockB = io.sockets.sockets.get(socketIdB);
  if (sockA) {
    sockA.join(roomId);
    const peer = getPlayerBySocketId(socketIdB);
    sockA.emit("proximity:connected", {
      roomId,
      peerUserId: userIdB,
      peerDisplayName: peer?.displayName ?? "Traveler",
    });
  }
  if (sockB) {
    sockB.join(roomId);
    const peer = getPlayerBySocketId(socketIdA);
    sockB.emit("proximity:connected", {
      roomId,
      peerUserId: userIdA,
      peerDisplayName: peer?.displayName ?? "Traveler",
    });
  }
}

function emitProximityDisconnected(io, evt) {
  const { roomId, socketIdA, socketIdB, userIdA, userIdB } = evt;
  const sockA = io.sockets.sockets.get(socketIdA);
  const sockB = io.sockets.sockets.get(socketIdB);
  if (sockA) {
    sockA.leave(roomId);
    sockA.emit("proximity:disconnected", { roomId, peerUserId: userIdB });
  }
  if (sockB) {
    sockB.leave(roomId);
    sockB.emit("proximity:disconnected", { roomId, peerUserId: userIdA });
  }
}

io.on("connection", (socket) => {
  socket.on("cosmos:join", async (payload, ack) => {
    const clientUserId = payload?.userId;
    const displayName = (payload?.displayName || "Traveler").slice(0, 32);
    const userId = clientUserId || uuidv4();
    const color = pickColor(userId);

    try {
      await User.findOneAndUpdate(
        { userId },
        { userId, displayName, lastPosition: { x: payload?.x ?? 400, y: payload?.y ?? 300 } },
        { upsert: true, new: true }
      );
    } catch (e) {
      console.error("Mongo upsert failed", e);
    }

    const x = Number(payload?.x) || 400 + Math.random() * 80;
    const y = Number(payload?.y) || 300 + Math.random() * 80;

    setPlayer(socket.id, {
      userId,
      x,
      y,
      displayName,
      color,
    });

    socket.emit("cosmos:welcome", {
      userId,
      socketId: socket.id,
      players: getPublicPlayers(),
      proximityRadius: PROXIMITY_RADIUS,
    });

    socket.broadcast.emit("player:joined", {
      socketId: socket.id,
      userId,
      x,
      y,
      displayName,
      color,
    });

    const diff = updatePositionAndDiffProximity(socket.id, x, y);
    for (const j of diff.joined) emitProximityConnected(io, j);

    if (typeof ack === "function") ack({ userId });
  });

  socket.on("move", (payload) => {
    const x = Number(payload?.x);
    const y = Number(payload?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const diff = updatePositionAndDiffProximity(socket.id, x, y);
    for (const j of diff.joined) emitProximityConnected(io, j);
    for (const l of diff.left) emitProximityDisconnected(io, l);

    socket.broadcast.emit("player:moved", {
      socketId: socket.id,
      x,
      y,
    });
  });

  socket.on("chat:send", (payload) => {
    const roomId = payload?.roomId;
    const text = (payload?.text || "").trim().slice(0, 500);
    if (!roomId || !text) return;
    if (!socket.rooms.has(roomId)) return;

    const me = getPlayerBySocketId(socket.id);
    if (!me) return;

    io.to(roomId).emit("chat:message", {
      roomId,
      fromUserId: me.userId,
      fromDisplayName: me.displayName,
      text,
      at: Date.now(),
    });
  });

  socket.on("disconnect", async () => {
    const p = getPlayerBySocketId(socket.id);
    if (p) {
      try {
        await User.updateOne(
          { userId: p.userId },
          { lastPosition: { x: p.x, y: p.y }, displayName: p.displayName }
        );
      } catch (e) {
        console.error("Mongo save on disconnect failed", e);
      }
    }

    const leavingId = socket.id;
    const leavingUserId = p?.userId;
    deletePlayer(socket.id);
    const diff = refreshProximityAfterLeave(leavingId, leavingUserId);
    for (const l of diff.left) emitProximityDisconnected(io, l);

    socket.broadcast.emit("player:left", { socketId: socket.id });
  });
});

async function main() {
  await connectDb(MONGODB_URI);
  server.listen(PORT, () => {
    console.log(`Cosmos server listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
