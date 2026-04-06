import { useEffect, useRef, useState } from "react";
import type { ActiveChat } from "../types";

type Props = {
  chats: Record<string, ActiveChat>;
  selfUserId: string | null;
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  onSend: (roomId: string, text: string) => void;
};

export function ChatPanel({
  chats,
  selfUserId,
  selectedRoomId,
  onSelectRoom,
  onSend,
}: Props) {
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const rooms = Object.values(chats);
  const active = (selectedRoomId && chats[selectedRoomId]) || rooms[0];

  useEffect(() => {
    const ids = Object.keys(chats);
    if (selectedRoomId === null && ids.length > 0) {
      onSelectRoom(ids[0]);
    }
  }, [chats, selectedRoomId, onSelectRoom]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active?.messages.length, active?.roomId]);

  if (rooms.length === 0) return null;

  const currentId = selectedRoomId ?? rooms[0].roomId;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-cosmos-mist/90 to-cosmos-deep/95 shadow-glow backdrop-blur-xl">
      <div className="relative border-b border-white/[0.06] bg-gradient-to-r from-violet-950/40 via-transparent to-cyan-950/30 px-4 py-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 ring-1 ring-white/10">
            <svg className="h-5 w-5 text-cyan-300/90" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold tracking-tight text-white">Proximity channel</p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">Active while your proximity fields overlap</p>
          </div>
        </div>
      </div>

      {rooms.length > 1 && (
        <div className="custom-scrollbar flex gap-1.5 overflow-x-auto border-b border-white/[0.05] px-3 py-2">
          {rooms.map((r) => (
            <button
              key={r.roomId}
              type="button"
              onClick={() => onSelectRoom(r.roomId)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                currentId === r.roomId
                  ? "bg-white/10 text-white ring-1 ring-cyan-500/30"
                  : "text-slate-500 hover:bg-white/5 hover:text-slate-300"
              }`}
            >
              {r.peerDisplayName}
            </button>
          ))}
        </div>
      )}

      <div className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {(active?.messages ?? []).map((m) => {
          const mine = m.fromUserId === selfUserId;
          return (
            <div key={`${m.at}-${m.fromUserId}-${m.text.slice(0, 12)}`} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm shadow-lg ${
                  mine
                    ? "bg-gradient-to-br from-violet-600 to-violet-700 text-white shadow-violet-950/30"
                    : "border border-white/[0.06] bg-cosmos-void/80 text-slate-100 shadow-black/20"
                }`}
              >
                {!mine && <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-cyan-400/90">{m.fromDisplayName}</p>}
                <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form
        className="border-t border-white/[0.06] bg-cosmos-void/40 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!active || !draft.trim()) return;
          onSend(active.roomId, draft.trim());
          setDraft("");
        }}
      >
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Send a signal…"
            maxLength={500}
            className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-cosmos-void/90 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-500/35 focus:outline-none focus:ring-2 focus:ring-cyan-500/15"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-950/30 transition hover:brightness-110 active:scale-[0.98]"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
