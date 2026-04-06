import { useCallback, useEffect, useMemo, useState } from "react";
import { io, Socket } from "socket.io-client";
import { CosmosCanvas } from "./components/CosmosCanvas";
import { ChatPanel } from "./components/ChatPanel";
import type { ActiveChat, PlayerState } from "./types";

/** Per-tab session id so two browser tabs do not share one identity (localStorage is shared across tabs). */
const USER_ID_KEY = "cosmos-user-id";

function getOrCreateUserId(): string {
  try {
    let id = sessionStorage.getItem(USER_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(USER_ID_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function socketUrl() {
  return import.meta.env.VITE_SOCKET_URL || window.location.origin;
}

function CosmosMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <circle cx="20" cy="20" r="8" className="fill-violet-400/90" />
      <circle cx="20" cy="20" r="14" stroke="url(#cosmos-ring)" strokeWidth="1.5" className="opacity-80" />
      <circle cx="20" cy="20" r="18" stroke="url(#cosmos-ring2)" strokeWidth="1" strokeDasharray="4 6" className="opacity-50" />
      <defs>
        <linearGradient id="cosmos-ring" x1="0" y1="0" x2="40" y2="40">
          <stop stopColor="#a78bfa" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <linearGradient id="cosmos-ring2" x1="40" y1="0" x2="0" y2="40">
          <stop stopColor="#22d3ee" stopOpacity="0.6" />
          <stop offset="1" stopColor="#c084fc" stopOpacity="0.4" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default function App() {
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [selfUserId, setSelfUserId] = useState<string | null>(null);
  const [selfSocketId, setSelfSocketId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Record<string, PlayerState>>({});
  const [proximityRadius, setProximityRadius] = useState(140);
  const [chats, setChats] = useState<Record<string, ActiveChat>>({});
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [connectionHint, setConnectionHint] = useState<string | null>(null);

  const activeConnections = useMemo(() => Object.values(chats).map((c) => c.peerDisplayName), [chats]);

  const handleMove = useCallback(
    (x: number, y: number) => {
      socket?.emit("move", { x, y });
    },
    [socket]
  );

  const attachSocketHandlers = useCallback((s: Socket) => {
    const onWelcome = (payload: {
      userId: string;
      socketId: string;
      players: Record<
        string,
        { userId: string; x: number; y: number; displayName: string; color: string }
      >;
      proximityRadius: number;
    }) => {
      setSelfUserId(payload.userId);
      setSelfSocketId(payload.socketId);
      setProximityRadius(payload.proximityRadius);
      const next: Record<string, PlayerState> = {};
      for (const [sid, p] of Object.entries(payload.players)) {
        next[sid] = {
          socketId: sid,
          userId: p.userId,
          x: p.x,
          y: p.y,
          displayName: p.displayName,
          color: p.color,
        };
      }
      setPlayers(next);
    };

    const onJoined = (p: {
      socketId: string;
      userId: string;
      x: number;
      y: number;
      displayName: string;
      color: string;
    }) => {
      setPlayers((prev) => ({
        ...prev,
        [p.socketId]: {
          socketId: p.socketId,
          userId: p.userId,
          x: p.x,
          y: p.y,
          displayName: p.displayName,
          color: p.color,
        },
      }));
    };

    const onMoved = (payload: { socketId: string; x: number; y: number }) => {
      setPlayers((prev) => {
        const cur = prev[payload.socketId];
        if (!cur) return prev;
        return {
          ...prev,
          [payload.socketId]: { ...cur, x: payload.x, y: payload.y },
        };
      });
    };

    const onLeft = (payload: { socketId: string }) => {
      setPlayers((prev) => {
        const n = { ...prev };
        delete n[payload.socketId];
        return n;
      });
    };

    const onProximityConnected = (payload: {
      roomId: string;
      peerUserId: string;
      peerDisplayName: string;
    }) => {
      setConnectionHint(`Near ${payload.peerDisplayName} — chat linked`);
      window.setTimeout(() => setConnectionHint(null), 3200);
      setChats((prev) => ({
        ...prev,
        [payload.roomId]: {
          roomId: payload.roomId,
          peerUserId: payload.peerUserId,
          peerDisplayName: payload.peerDisplayName,
          messages: prev[payload.roomId]?.messages ?? [],
        },
      }));
      setSelectedRoomId(payload.roomId);
    };

    const onProximityDisconnected = (payload: { roomId: string; peerUserId: string }) => {
      setChats((prev) => {
        const n = { ...prev };
        delete n[payload.roomId];
        return n;
      });
      setSelectedRoomId((cur) => (cur === payload.roomId ? null : cur));
    };

    const onChatMessage = (m: {
      roomId: string;
      fromUserId: string;
      fromDisplayName: string;
      text: string;
      at: number;
    }) => {
      setChats((prev) => {
        const room = prev[m.roomId];
        if (!room) return prev;
        return {
          ...prev,
          [m.roomId]: {
            ...room,
            messages: [...room.messages, { ...m }],
          },
        };
      });
    };

    s.on("cosmos:welcome", onWelcome);
    s.on("player:joined", onJoined);
    s.on("player:moved", onMoved);
    s.on("player:left", onLeft);
    s.on("proximity:connected", onProximityConnected);
    s.on("proximity:disconnected", onProximityDisconnected);
    s.on("chat:message", onChatMessage);
  }, []);

  const enterCosmos = () => {
    const s = io(socketUrl(), {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      autoConnect: false,
    });
    attachSocketHandlers(s);
    setSocket(s);
    s.connect();
    s.once("connect", () => {
      const userId = getOrCreateUserId();
      s.emit(
        "cosmos:join",
        {
          userId,
          displayName: name.trim() || "Traveler",
          x: 400 + Math.random() * 120,
          y: 280 + Math.random() * 120,
        },
        () => {
          setJoined(true);
        }
      );
    });
  };

  useEffect(() => {
    return () => {
      socket?.disconnect();
    };
  }, [socket]);

  const sendChat = (roomId: string, text: string) => {
    socket?.emit("chat:send", { roomId, text });
  };

  return (
    <div className="relative flex min-h-full flex-col">
      {/* Ambient background */}
      <div
        className="pointer-events-none fixed inset-0 -z-20 bg-cosmos-void"
        aria-hidden
      />
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_90%_60%_at_50%_-30%,rgba(109,40,217,0.22),transparent_55%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_50%_45%_at_100%_20%,rgba(34,211,238,0.09),transparent)]"
        aria-hidden
      />
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_40%_35%_at_0%_80%,rgba(192,132,252,0.08),transparent)]"
        aria-hidden
      />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-cosmos-grid opacity-[0.5]" aria-hidden />

      <header className="relative border-b border-white/[0.06] bg-cosmos-deep/40 px-4 py-6 backdrop-blur-xl sm:py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="animate-fade-up flex gap-4">
            <div className="hidden shrink-0 sm:block">
              <CosmosMark className="h-14 w-14 drop-shadow-glow-sm" />
            </div>
            <div>
              <p className="font-display text-[0.65rem] font-bold uppercase tracking-[0.35em] text-cyan-400/80">
                Multiplayer space
              </p>
              <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                <span className="text-gradient-cosmos">Virtual Cosmos</span>
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
                Drift with <span className="text-slate-300">WASD</span> or arrow keys. When your field overlaps another
                traveler&apos;s, a private channel opens—step away and it fades.
              </p>
            </div>
          </div>

          {!joined && (
            <div className="animate-fade-up flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 shadow-glow backdrop-blur-md sm:min-w-[280px]">
              <label htmlFor="display-name" className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Display name
              </label>
              <input
                id="display-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="How should we call you?"
                maxLength={32}
                className="w-full rounded-xl border border-white/[0.08] bg-cosmos-void/80 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-violet-500/40 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
              <button
                type="button"
                onClick={enterCosmos}
                className="group relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/40 transition hover:brightness-110 active:scale-[0.98]"
              >
                <span className="relative z-10">Enter the cosmos</span>
                <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/15 to-white/0 opacity-0 transition group-hover:opacity-100" />
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 lg:flex-row lg:gap-8">
        <section className="flex min-h-[560px] flex-1 flex-col gap-4 lg:min-h-[680px]">
          {joined && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-500">You</span>
                <span className="rounded-lg border border-white/[0.06] bg-white/[0.04] px-3 py-1.5 font-medium text-slate-100 shadow-inner">
                  {players[selfSocketId ?? ""]?.displayName ?? "…"}
                </span>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/5 px-4 py-1.5 text-xs text-cyan-200/90 shadow-glow-sm">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-40" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
                </span>
                <span className="text-slate-400">Online</span>
                <span className="font-display font-semibold text-white">{Object.keys(players).length}</span>
              </div>
            </div>
          )}

          {connectionHint && (
            <div
              className="animate-fade-up rounded-xl border border-emerald-400/25 bg-gradient-to-r from-emerald-950/80 to-cyan-950/40 px-4 py-3 text-sm text-emerald-100 shadow-inner backdrop-blur-sm"
              role="status"
            >
              <span className="mr-2 inline-block text-emerald-400">✦</span>
              {connectionHint}
            </div>
          )}

          <div className="relative min-h-[520px] flex-1 lg:min-h-[640px]">
            <div className="absolute -inset-px rounded-2xl bg-gradient-to-br from-violet-500/50 via-fuchsia-500/20 to-cyan-500/40 opacity-80 blur-sm" aria-hidden />
            <div className="absolute inset-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-cosmos-deep/80 shadow-2xl shadow-black/40 ring-1 ring-white/[0.06]">
              <CosmosCanvas
                players={players}
                selfSocketId={selfSocketId}
                proximityRadius={proximityRadius}
                enabled={joined}
                onMove={handleMove}
              />
            </div>
          </div>

          {joined && (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-xs text-slate-400 shadow-inner backdrop-blur-sm">
              <span className="font-medium text-slate-500">Proximity links </span>
              {activeConnections.length === 0 ? (
                <span className="text-slate-500">— wander until your rings meet another traveler.</span>
              ) : (
                <span className="text-cyan-300/90">{activeConnections.join(" · ")}</span>
              )}
            </div>
          )}
        </section>

        {joined && Object.keys(chats).length > 0 && (
          <aside className="h-[min(520px,70vh)] w-full shrink-0 lg:w-[22rem]">
            <ChatPanel
              chats={chats}
              selfUserId={selfUserId}
              selectedRoomId={selectedRoomId}
              onSelectRoom={setSelectedRoomId}
              onSend={sendChat}
            />
          </aside>
        )}
      </main>

      <footer className="mt-auto border-t border-white/[0.05] bg-cosmos-deep/30 px-4 py-5 text-center backdrop-blur-sm">
        <p className="text-xs text-slate-600">
          The ring around you is your voice range — <span className="text-slate-500">Virtual Cosmos</span>
        </p>
      </footer>
    </div>
  );
}
