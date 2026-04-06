/** World units; same scale as client canvas world */
export const PROXIMITY_RADIUS = 140;

const players = new Map();
/** @type {Set<string>} keys "socketIdA|socketIdB" (lexicographic by socket id) */
let activePairKeys = new Set();

/** Pair two socket ids (not userIds) so two tabs with the same stored userId still get separate links. */
function socketPairKey(socketIdA, socketIdB) {
  return socketIdA < socketIdB ? `${socketIdA}|${socketIdB}` : `${socketIdB}|${socketIdA}`;
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function computePairsInRange() {
  const ids = [...players.keys()];
  const next = new Set();
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const pi = players.get(ids[i]);
      const pj = players.get(ids[j]);
      if (pi && pj && distance(pi, pj) < PROXIMITY_RADIUS) {
        next.add(socketPairKey(ids[i], ids[j]));
      }
    }
  }
  return next;
}

export function getPlayersMap() {
  return players;
}

export function getPlayerBySocketId(socketId) {
  return players.get(socketId);
}

export function setPlayer(socketId, data) {
  players.set(socketId, data);
}

export function deletePlayer(socketId) {
  players.delete(socketId);
}

export function getPublicPlayers() {
  const out = {};
  for (const [socketId, p] of players) {
    out[socketId] = {
      userId: p.userId,
      x: p.x,
      y: p.y,
      displayName: p.displayName,
      color: p.color,
    };
  }
  return out;
}

/**
 * Update position and return proximity diff: { joined: [...], left: [...] }
 * Each entry: { pairKey, userIdA, userIdB, socketIdA, socketIdB }
 */
export function updatePositionAndDiffProximity(socketId, x, y) {
  const p = players.get(socketId);
  if (!p) return { joined: [], left: [] };
  p.x = x;
  p.y = y;

  const nextPairs = computePairsInRange();
  const joined = [];
  const left = [];

  for (const key of nextPairs) {
    if (!activePairKeys.has(key)) {
      const [socketIdA, socketIdB] = key.split("|");
      const pA = players.get(socketIdA);
      const pB = players.get(socketIdB);
      if (pA && pB) {
        joined.push({
          pairKey: key,
          roomId: `pair:${key}`,
          userIdA: pA.userId,
          userIdB: pB.userId,
          socketIdA,
          socketIdB,
        });
      }
    }
  }

  for (const key of activePairKeys) {
    if (!nextPairs.has(key)) {
      const [socketIdA, socketIdB] = key.split("|");
      const pA = players.get(socketIdA);
      const pB = players.get(socketIdB);
      left.push({
        pairKey: key,
        roomId: `pair:${key}`,
        userIdA: pA?.userId,
        userIdB: pB?.userId,
        socketIdA,
        socketIdB,
      });
    }
  }

  activePairKeys = nextPairs;
  return { joined, left };
}

/**
 * Recompute pairs after a player leaves (e.g. disconnect).
 * Pass disconnected socket id + userId so the removed peer is still known for `proximity:disconnected`.
 */
export function refreshProximityAfterLeave(disconnectedSocketId, disconnectedUserId) {
  const nextPairs = computePairsInRange();
  const left = [];

  for (const key of activePairKeys) {
    if (!nextPairs.has(key)) {
      const [socketIdA, socketIdB] = key.split("|");
      let userIdA = players.get(socketIdA)?.userId;
      let userIdB = players.get(socketIdB)?.userId;
      if (socketIdA === disconnectedSocketId) userIdA = disconnectedUserId;
      if (socketIdB === disconnectedSocketId) userIdB = disconnectedUserId;
      left.push({
        pairKey: key,
        roomId: `pair:${key}`,
        userIdA,
        userIdB,
        socketIdA,
        socketIdB,
      });
    }
  }

  activePairKeys = nextPairs;
  return { joined: [], left };
}
