import { useEffect, useRef } from "react";
import { Application, Container, Graphics, Text } from "pixi.js";
import type { PlayerState } from "../types";

const WORLD_W = 2400;
const WORLD_H = 1600;
const SPEED_PX_S = 340;
const MOVE_EMIT_MS = 45;
const AVATAR_R = 22;

type Props = {
  players: Record<string, PlayerState>;
  selfSocketId: string | null;
  proximityRadius: number;
  enabled: boolean;
  onMove: (x: number, y: number) => void;
};

export function CosmosCanvas({
  players,
  selfSocketId,
  proximityRadius,
  enabled,
  onMove,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playersRef = useRef(players);
  playersRef.current = players;

  const selfSocketIdRef = useRef(selfSocketId);
  selfSocketIdRef.current = selfSocketId;

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const selfPosRef = useRef({ x: 400, y: 300 });
  const keysRef = useRef<Record<string, boolean>>({});
  const lastEmitRef = useRef(0);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const spritesRef = useRef<
    Map<
      string,
      {
        root: Container;
        body: Graphics;
        labelBg: Graphics;
        label: Text;
        color: string;
        name: string;
      }
    >
  >(new Map());

  const selfInitRef = useRef(false);
  useEffect(() => {
    selfInitRef.current = false;
  }, [selfSocketId]);

  useEffect(() => {
    if (!selfSocketId || !players[selfSocketId] || selfInitRef.current) return;
    const p = players[selfSocketId];
    selfPosRef.current = { x: p.x, y: p.y };
    selfInitRef.current = true;
  }, [selfSocketId, players]);

  const proximityRef = useRef(proximityRadius);
  proximityRef.current = proximityRadius;

  /** Keeps server position in sync when the tab is throttled or the player is idle (proximity uses server coords). */
  useEffect(() => {
    if (!enabled || !selfSocketId) return;
    const tick = () => {
      onMoveRef.current(selfPosRef.current.x, selfPosRef.current.y);
    };
    const id = window.setInterval(tick, 200);
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, selfSocketId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let app: Application | null = null;
    let ro: ResizeObserver | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    (async () => {
      const a = new Application();
      await a.init({
        width: host.clientWidth || 800,
        height: host.clientHeight || 600,
        background: 0x060912,
        antialias: true,
        resolution: typeof window !== "undefined" ? window.devicePixelRatio : 1,
        autoDensity: true,
      });

      if (disposed) {
        a.destroy(true);
        return;
      }

      app = a;
      const world = new Container();
      a.stage.addChild(world);

      // Starfield (subtle, deterministic-ish based on world size)
      const stars = new Graphics();
      const starCount = 520;
      for (let i = 0; i < starCount; i++) {
        // simple LCG-ish without storing seed
        const t = (i * 9301 + 49297) % 233280;
        const u = (i * 23333 + 12345) % 233280;
        const x = (t / 233280) * WORLD_W;
        const y = (u / 233280) * WORLD_H;
        const r = 0.8 + ((i * 17) % 100) / 140;
        const aStar = 0.12 + (((i * 29) % 100) / 100) * 0.25;
        stars.circle(x, y, r);
        stars.fill({ color: 0xe2e8f0, alpha: aStar });
      }

      const grid = new Graphics();
      const step = 96;
      for (let x = 0; x <= WORLD_W; x += step) {
        grid.moveTo(x, 0);
        grid.lineTo(x, WORLD_H);
      }
      for (let y = 0; y <= WORLD_H; y += step) {
        grid.moveTo(0, y);
        grid.lineTo(WORLD_W, y);
      }
      grid.stroke({ width: 1, color: 0x1e293b, alpha: 0.32 });

      const ring = new Graphics();
      const border = new Graphics();
      border.rect(0, 0, WORLD_W, WORLD_H);
      border.stroke({ width: 2, color: 0x4c1d95, alpha: 0.35 });

      world.addChild(stars);
      world.addChild(grid);
      world.addChild(border);
      world.addChild(ring);

      host.appendChild(a.canvas);

      const resize = () => {
        if (!host) return;
        a.renderer.resize(host.clientWidth, host.clientHeight);
      };
      ro = new ResizeObserver(resize);
      ro.observe(host);
      resize();

      const syncPlayers = () => {
        const pl = playersRef.current;
        const sid = selfSocketIdRef.current;
        const seen = new Set<string>();

        for (const [socketId, p] of Object.entries(pl)) {
          seen.add(socketId);
          let entry = spritesRef.current.get(socketId);
          if (!entry) {
            const root = new Container();
            const body = new Graphics();
            const labelBg = new Graphics();
            const label = new Text({
              text: p.displayName,
              style: {
                fontFamily: "DM Sans, sans-serif",
                fontSize: 15,
                fill: 0xf8fafc,
                fontWeight: "600",
              },
            });
            label.anchor.set(0.5, 0);
            label.y = AVATAR_R + 10;
            root.addChild(body);
            root.addChild(labelBg);
            root.addChild(label);
            world.addChild(root);
            entry = { root, body, labelBg, label, color: p.color, name: p.displayName };
            spritesRef.current.set(socketId, entry);
          }

          if (entry.color !== p.color || entry.name !== p.displayName) {
            entry.color = p.color;
            entry.name = p.displayName;
            entry.label.text = p.displayName;
          }

          const col = parseInt(p.color.replace("#", ""), 16);
          entry.body.clear();
          // avatar with subtle outline + specular dot
          entry.body.circle(0, 0, AVATAR_R);
          entry.body.fill({ color: col });
          entry.body.circle(0, 0, AVATAR_R);
          entry.body.stroke({ width: 2, color: 0x0b1020, alpha: 0.55 });
          entry.body.circle(-7, -7, 4);
          entry.body.fill({ color: 0xffffff, alpha: 0.18 });

          // label pill background (recomputed each frame; cheap)
          const padX = 10;
          const padY = 6;
          const w = Math.max(56, entry.label.width + padX * 2);
          const h = entry.label.height + padY * 2;
          entry.labelBg.clear();
          entry.labelBg.roundRect(-w / 2, entry.label.y - padY, w, h, 999);
          entry.labelBg.fill({ color: 0x05060c, alpha: 0.55 });
          entry.labelBg.roundRect(-w / 2, entry.label.y - padY, w, h, 999);
          entry.labelBg.stroke({ width: 1, color: 0x22d3ee, alpha: 0.16 });

          if (socketId === sid) {
            entry.root.x = selfPosRef.current.x;
            entry.root.y = selfPosRef.current.y;
          } else {
            entry.root.x = p.x;
            entry.root.y = p.y;
          }
        }

        for (const [id, spr] of spritesRef.current) {
          if (!seen.has(id)) {
            world.removeChild(spr.root);
            spr.root.destroy({ children: true });
            spritesRef.current.delete(id);
          }
        }

        ring.clear();
        if (sid) {
          ring.circle(selfPosRef.current.x, selfPosRef.current.y, proximityRef.current);
          ring.stroke({ width: 2, color: 0x22d3ee, alpha: 0.35 });
          ring.circle(selfPosRef.current.x, selfPosRef.current.y, proximityRef.current);
          ring.stroke({ width: 10, color: 0x7c3aed, alpha: 0.06 });
        }

        const vx = a.renderer.width;
        const vy = a.renderer.height;
        world.position.set(vx / 2 - selfPosRef.current.x, vy / 2 - selfPosRef.current.y);
      };

      a.ticker.add(() => {
        if (!enabledRef.current) return;
        const sid = selfSocketIdRef.current;
        if (!sid) return;

        const k = keysRef.current;
        let dx = 0;
        let dy = 0;
        if (k["KeyW"] || k["ArrowUp"]) dy -= 1;
        if (k["KeyS"] || k["ArrowDown"]) dy += 1;
        if (k["KeyA"] || k["ArrowLeft"]) dx -= 1;
        if (k["KeyD"] || k["ArrowRight"]) dx += 1;
        if (dx !== 0 && dy !== 0) {
          const inv = 0.70710678;
          dx *= inv;
          dy *= inv;
        }

        const dt = a.ticker.deltaMS / 1000;
        if (dx !== 0 || dy !== 0) {
          selfPosRef.current.x += dx * SPEED_PX_S * dt;
          selfPosRef.current.y += dy * SPEED_PX_S * dt;
          selfPosRef.current.x = Math.max(AVATAR_R + 8, Math.min(WORLD_W - (AVATAR_R + 8), selfPosRef.current.x));
          selfPosRef.current.y = Math.max(AVATAR_R + 8, Math.min(WORLD_H - (AVATAR_R + 8), selfPosRef.current.y));

          const now = performance.now();
          if (now - lastEmitRef.current >= MOVE_EMIT_MS) {
            lastEmitRef.current = now;
            onMoveRef.current(selfPosRef.current.x, selfPosRef.current.y);
          }
        }

        syncPlayers();
      });
    })();

    return () => {
      disposed = true;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      ro?.disconnect();
      spritesRef.current.clear();
      if (app) {
        app.destroy(true, { children: true, texture: true });
        app = null;
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="h-full min-h-[420px] w-full overflow-hidden bg-transparent"
    />
  );
}
