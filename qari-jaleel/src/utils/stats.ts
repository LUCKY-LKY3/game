import { useSyncExternalStore } from 'react';

/** Counters the street engine collects during one run */
export interface RunCounters {
  hits: number;
  hitsTaken: number;
  damageDealt: number;
  damageTaken: number;
  dodges: number;
  parries: number;
  guardBreaks: number;
  throws: number;
  onBeat: number;
  finishers: number;
  powerMoves: number;
  pots: number;
  props: number;
  haystacks: number;
  chai: number;
  coconuts: number;
  sheep: number;
}
export function emptyCounters(): RunCounters {
  return { hits: 0, hitsTaken: 0, damageDealt: 0, damageTaken: 0, dodges: 0, parries: 0, guardBreaks: 0, throws: 0, onBeat: 0, finishers: 0, powerMoves: 0, pots: 0, props: 0, haystacks: 0, chai: 0, coconuts: 0, sheep: 0 };
}

export interface FighterRecord {
  runs: number;
  wins: number;
  bestCombo: number;
  bestWave: number;
  bestScore: number;
}
export interface RunHistoryItem {
  t: number;
  mode: 'street' | 'endless' | 'daily' | 'arcade';
  score: number;
  wave: number;
  victory: boolean;
  ids: string[];
  /** arcade: the boss fought */
  boss?: string;
}

/** Lifetime stats kept on this device */
export interface LifetimeRecord {
  runs: number;
  wins: number;
  endlessRuns: number;
  cousins: number;
  rickshawed: number;
  bosses: number;
  timeSec: number;
  bestCombo: number;
  bestWave: number;
  bestEndlessScore: number;
  /** best style grade reached (0 D .. 4 S) */
  bestStyle: number;
  winStreak: number;
  bestWinStreak: number;
  dayStreak: number;
  bestDayStreak: number;
  lastDay: string;
  tot: RunCounters;
  fighters: Record<string, FighterRecord>;
  pairs: Record<string, { runs: number; wins: number }>;
  history: RunHistoryItem[];
  arcade: {
    fights: number;
    wins: number;
    cleared: number;
    bossWins: Record<string, number>;
    bossBest: Record<string, { time: number; taken: number }>;
  };
}

const KEY = 'mafia-bhaiyas-stats-v1';
function fresh(): LifetimeRecord {
  return {
    runs: 0,
    wins: 0,
    endlessRuns: 0,
    cousins: 0,
    rickshawed: 0,
    bosses: 0,
    timeSec: 0,
    bestCombo: 0,
    bestWave: 0,
    bestEndlessScore: 0,
    bestStyle: 0,
    winStreak: 0,
    bestWinStreak: 0,
    dayStreak: 0,
    bestDayStreak: 0,
    lastDay: '',
    tot: emptyCounters(),
    fighters: {},
    pairs: {},
    history: [],
    arcade: { fights: 0, wins: 0, cleared: 0, bossWins: {}, bossBest: {} },
  };
}

function load(): LifetimeRecord {
  const base = fresh();
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const p = JSON.parse(raw) as Partial<LifetimeRecord>;
      const fighters: Record<string, FighterRecord> = {};
      for (const [id, f] of Object.entries(p.fighters ?? {})) {
        fighters[id] = { runs: 0, wins: 0, bestCombo: 0, bestWave: 0, bestScore: 0, ...(f as Partial<FighterRecord>) };
      }
      return {
        ...base,
        ...p,
        tot: { ...base.tot, ...(p.tot ?? {}) },
        fighters,
        pairs: p.pairs ?? {},
        history: p.history ?? [],
        arcade: { ...base.arcade, ...(p.arcade ?? {}), bossWins: p.arcade?.bossWins ?? {}, bossBest: p.arcade?.bossBest ?? {} },
      };
    }
  } catch {
    // ignore
  }
  return base;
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

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayDiff(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}
/** Updates the days-in-a-row streak when something is played today */
function withDayStreak(s: LifetimeRecord): Pick<LifetimeRecord, 'dayStreak' | 'bestDayStreak' | 'lastDay'> {
  const t = today();
  if (s.lastDay === t) return { dayStreak: s.dayStreak, bestDayStreak: s.bestDayStreak, lastDay: t };
  const streak = s.lastDay && dayDiff(s.lastDay, t) === 1 ? s.dayStreak + 1 : 1;
  return { dayStreak: streak, bestDayStreak: Math.max(s.bestDayStreak, streak), lastDay: t };
}
function addCounters(a: RunCounters, b: Partial<RunCounters>): RunCounters {
  const out = { ...a };
  for (const k of Object.keys(out) as (keyof RunCounters)[]) out[k] += b[k] ?? 0;
  return out;
}
function pushHistory(h: RunHistoryItem[], item: RunHistoryItem): RunHistoryItem[] {
  return [item, ...h].slice(0, 20);
}

export interface StreetRunStats {
  mode: 'street' | 'endless' | 'daily';
  victory: boolean;
  cousins: number;
  rickshawed: number;
  bosses: number;
  timeSec: number;
  combo: number;
  wave: number;
  score: number;
  bestStyle: number;
  fighterIds: string[];
  counters: RunCounters;
}

export function recordStreetRun(r: StreetRunStats) {
  const endless = r.mode === 'endless';
  const fighters = { ...state.fighters };
  for (const id of r.fighterIds) {
    const f = fighters[id] ?? { runs: 0, wins: 0, bestCombo: 0, bestWave: 0, bestScore: 0 };
    fighters[id] = {
      runs: f.runs + 1,
      wins: f.wins + (r.victory ? 1 : 0),
      bestCombo: Math.max(f.bestCombo, r.combo),
      bestWave: endless ? Math.max(f.bestWave, r.wave) : f.bestWave,
      bestScore: endless ? Math.max(f.bestScore, r.score) : f.bestScore,
    };
  }
  const pairs = { ...state.pairs };
  if (r.fighterIds.length === 2) {
    const k = [...r.fighterIds].sort().join('|');
    const p = pairs[k] ?? { runs: 0, wins: 0 };
    pairs[k] = { runs: p.runs + 1, wins: p.wins + (r.victory ? 1 : 0) };
  }
  const streak = r.victory ? state.winStreak + 1 : 0;
  commit({
    ...state,
    ...withDayStreak(state),
    runs: state.runs + 1,
    wins: state.wins + (r.victory ? 1 : 0),
    endlessRuns: state.endlessRuns + (endless ? 1 : 0),
    cousins: state.cousins + r.cousins,
    rickshawed: state.rickshawed + r.rickshawed,
    bosses: state.bosses + r.bosses,
    timeSec: state.timeSec + r.timeSec,
    bestCombo: Math.max(state.bestCombo, r.combo),
    bestWave: endless ? Math.max(state.bestWave, r.wave) : state.bestWave,
    bestEndlessScore: endless ? Math.max(state.bestEndlessScore, r.score) : state.bestEndlessScore,
    bestStyle: Math.max(state.bestStyle, r.bestStyle),
    winStreak: streak,
    bestWinStreak: Math.max(state.bestWinStreak, streak),
    tot: addCounters(state.tot, r.counters),
    fighters,
    pairs,
    history: pushHistory(state.history, { t: Date.now(), mode: r.mode, score: r.score, wave: r.wave, victory: r.victory, ids: r.fighterIds }),
  });
}

export function recordArcadeFight(fighterId: string, bossId: string, won: boolean, lastBoss: boolean, combo: number, timeSec = 0, damageTaken = 0, damageDealt = 0) {
  const fighters = { ...state.fighters };
  const f = fighters[fighterId] ?? { runs: 0, wins: 0, bestCombo: 0, bestWave: 0, bestScore: 0 };
  fighters[fighterId] = { ...f, runs: f.runs + 1, wins: f.wins + (won ? 1 : 0), bestCombo: Math.max(f.bestCombo, combo) };
  const bossWins = { ...state.arcade.bossWins };
  const bossBest = { ...state.arcade.bossBest };
  if (won) {
    bossWins[bossId] = (bossWins[bossId] ?? 0) + 1;
    const prev = bossBest[bossId];
    bossBest[bossId] = {
      time: timeSec > 0 ? (prev && prev.time > 0 ? Math.min(prev.time, timeSec) : timeSec) : (prev?.time ?? 0),
      taken: prev ? Math.min(prev.taken, damageTaken) : damageTaken,
    };
  }
  const streak = won ? state.winStreak + 1 : 0;
  commit({
    ...state,
    ...withDayStreak(state),
    bestCombo: Math.max(state.bestCombo, combo),
    winStreak: streak,
    bestWinStreak: Math.max(state.bestWinStreak, streak),
    tot: addCounters(state.tot, { damageDealt, damageTaken }),
    fighters,
    history: pushHistory(state.history, { t: Date.now(), mode: 'arcade', score: Math.round(damageDealt), wave: 0, victory: won, ids: [fighterId], boss: bossId }),
    arcade: {
      fights: state.arcade.fights + 1,
      wins: state.arcade.wins + (won ? 1 : 0),
      cleared: state.arcade.cleared + (won && lastBoss ? 1 : 0),
      bossWins,
      bossBest,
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
