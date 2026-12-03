import { useSyncExternalStore } from 'react';

/** Lifetime stats kept on this device */
export interface LifetimeRecord {
  runs: number;
  wins: number;
  endlessRuns: number;
  cousins: number;
  bosses: number;
  timeSec: number;
  bestCombo: number;
  bestWave: number;
  bestEndlessScore: number;
  fighters: Record<string, { runs: number; wins: number }>;
  arcade: { fights: number; wins: number; cleared: number; bossWins: Record<string, number> };
}

const KEY = 'mafia-bhaiyas-stats-v1';
const EMPTY: LifetimeRecord = {
  runs: 0,
  wins: 0,
  endlessRuns: 0,
  cousins: 0,
  bosses: 0,
  timeSec: 0,
  bestCombo: 0,
  bestWave: 0,
  bestEndlessScore: 0,
  fighters: {},
  arcade: { fights: 0, wins: 0, cleared: 0, bossWins: {} },
};

function load(): LifetimeRecord {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const p = JSON.parse(raw) as Partial<LifetimeRecord>;
      return { ...EMPTY, ...p, arcade: { ...EMPTY.arcade, ...(p.arcade ?? {}) }, fighters: p.fighters ?? {} };
    }
  } catch {
    // ignore
  }
  return { ...EMPTY, fighters: {}, arcade: { ...EMPTY.arcade, bossWins: {} } };
}

let state = load();
const listeners = new Set<() => void>();
function commit(next: LifetimeRecord) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  listeners.forEach((l) => l());
}

export interface StreetRunStats {
  endless: boolean;
  victory: boolean;
  cousins: number;
  bosses: number;
  timeSec: number;
  combo: number;
  wave: number;
  score: number;
  fighterIds: string[];
}

export function recordStreetRun(r: StreetRunStats) {
  const fighters = { ...state.fighters };
  for (const id of r.fighterIds) {
    const f = fighters[id] ?? { runs: 0, wins: 0 };
    fighters[id] = { runs: f.runs + 1, wins: f.wins + (r.victory ? 1 : 0) };
  }
  commit({
    ...state,
    runs: state.runs + 1,
    wins: state.wins + (r.victory ? 1 : 0),
    endlessRuns: state.endlessRuns + (r.endless ? 1 : 0),
    cousins: state.cousins + r.cousins,
    bosses: state.bosses + r.bosses,
    timeSec: state.timeSec + r.timeSec,
    bestCombo: Math.max(state.bestCombo, r.combo),
    bestWave: r.endless ? Math.max(state.bestWave, r.wave) : state.bestWave,
    bestEndlessScore: r.endless ? Math.max(state.bestEndlessScore, r.score) : state.bestEndlessScore,
    fighters,
  });
}

export function recordArcadeFight(fighterId: string, bossId: string, won: boolean, lastBoss: boolean, combo: number) {
  const fighters = { ...state.fighters };
  const f = fighters[fighterId] ?? { runs: 0, wins: 0 };
  fighters[fighterId] = { runs: f.runs + 1, wins: f.wins + (won ? 1 : 0) };
  const bossWins = { ...state.arcade.bossWins };
  if (won) bossWins[bossId] = (bossWins[bossId] ?? 0) + 1;
  commit({
    ...state,
    bestCombo: Math.max(state.bestCombo, combo),
    fighters,
    arcade: {
      fights: state.arcade.fights + 1,
      wins: state.arcade.wins + (won ? 1 : 0),
      cleared: state.arcade.cleared + (won && lastBoss ? 1 : 0),
      bossWins,
    },
  });
}

export function useStats(): LifetimeRecord {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => state
  );
}
