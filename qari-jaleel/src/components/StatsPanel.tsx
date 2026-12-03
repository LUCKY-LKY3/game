import { useState } from 'react';
import { useStats, type LifetimeRecord } from '../utils/stats';
import { createStarterRoster } from '../data/roster';
import { ARCADE_BOSS_IDS, getArcadeBossProfile } from '../data/arcadeBosses';

type Tab = 'overview' | 'skill' | 'fighters' | 'fun' | 'runs';
const TABS: [Tab, string][] = [
  ['overview', 'Overview'],
  ['skill', 'Skill'],
  ['fighters', 'Fighters'],
  ['fun', 'Fun'],
  ['runs', 'Recent'],
];
const GRADES = ['D', 'C', 'B', 'A', 'S'];

const fmtTime = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${Math.floor(sec % 60)}s`;
};
const nick = (name: string) => name.replace(/^.*'(.*)'.*$/, '$1');
const n = (v: number) => v.toLocaleString();

function Tile({ label, value, color = '#F8F4EC' }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="border border-[#F8F4EC]/10 bg-[#1D1916] px-2.5 py-1.5">
      <div className="text-[9px] font-black tracking-[0.14em] text-[#B6AA9A] uppercase">{label}</div>
      <div className="font-mono-num text-lg leading-tight font-black" style={{ color }}>
        {value}
      </div>
    </div>
  );
}
const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">{children}</div>;
const Head = ({ children }: { children: React.ReactNode }) => <div className="mt-3 mb-1 text-[10px] font-black tracking-[0.16em] text-[#F59E0B] uppercase">{children}</div>;

function Overview({ s }: { s: LifetimeRecord }) {
  const total = s.runs + s.arcade.fights;
  const wins = s.wins + s.arcade.wins;
  return (
    <>
      <Grid>
        <Tile label="Games played" value={n(total)} />
        <Tile label="Win rate" value={total ? `${Math.round((wins / total) * 100)}%` : '–'} color="#4ADE80" />
        <Tile label="Time played" value={fmtTime(s.timeSec)} />
        <Tile label="Cousins beaten" value={n(s.cousins)} color="#F59E0B" />
        <Tile label="Bosses beaten" value={s.bosses} color="#EF4444" />
        <Tile label="Best combo" value={s.bestCombo} color="#38BDF8" />
        <Tile label="Best Endless wave" value={s.bestWave} color="#FACC15" />
        <Tile label="Best Endless score" value={n(s.bestEndlessScore)} color="#FACC15" />
      </Grid>
      <Head>Streaks</Head>
      <Grid>
        <Tile label="Win streak" value={s.winStreak} color="#4ADE80" />
        <Tile label="Best win streak" value={s.bestWinStreak} color="#4ADE80" />
        <Tile label="Days in a row" value={s.dayStreak} color="#F472B6" />
        <Tile label="Best days in a row" value={s.bestDayStreak} color="#F472B6" />
      </Grid>
    </>
  );
}

function Skill({ s }: { s: LifetimeRecord }) {
  const t = s.tot;
  const ratio = t.damageTaken > 0 ? (t.damageDealt / t.damageTaken).toFixed(1) : t.damageDealt > 0 ? '∞' : '–';
  return (
    <>
      <Grid>
        <Tile label="Best style grade" value={GRADES[s.bestStyle] ?? 'D'} color="#F472B6" />
        <Tile label="Hits landed" value={n(t.hits)} />
        <Tile label="Finishers" value={n(t.finishers)} color="#FDE047" />
        <Tile label="Power moves" value={n(t.powerMoves)} color="#F59E0B" />
        <Tile label="Perfect dodges" value={n(t.dodges)} color="#5EEAD4" />
        <Tile label="Parries" value={n(t.parries)} color="#FDE047" />
        <Tile label="Guard breaks" value={n(t.guardBreaks)} color="#FB923C" />
        <Tile label="Throws" value={n(t.throws)} color="#C084FC" />
        <Tile label="On-beat hits" value={n(t.onBeat)} color="#38BDF8" />
      </Grid>
      <Head>Damage</Head>
      <Grid>
        <Tile label="Dealt" value={n(t.damageDealt)} color="#4ADE80" />
        <Tile label="Taken" value={n(t.damageTaken)} color="#F87171" />
        <Tile label="Dealt per taken" value={ratio} />
        <Tile label="Hits taken" value={n(t.hitsTaken)} color="#F87171" />
      </Grid>
    </>
  );
}

function Fighters({ s }: { s: LifetimeRecord }) {
  const roster = createStarterRoster();
  const name = (id: string) => nick(roster.find((f) => f.id === id)?.name ?? id);
  const played = roster.map((f) => ({ id: f.id, ...(s.fighters[f.id] ?? { runs: 0, wins: 0, bestCombo: 0, bestWave: 0, bestScore: 0 }) }));
  const fav = [...played].sort((a, b) => b.runs - a.runs)[0];
  const pairEntries = Object.entries(s.pairs).sort((a, b) => b[1].wins - a[1].wins || b[1].runs - a[1].runs);
  const bestPair = pairEntries[0];
  return (
    <>
      <Grid>
        <Tile label="Favourite fighter" value={fav && fav.runs > 0 ? name(fav.id) : '–'} color="#F59E0B" />
        <Tile label="Best squad" value={bestPair ? bestPair[0].split('|').map(name).join(' + ') : '–'} color="#38BDF8" />
      </Grid>
      <Head>Per fighter</Head>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px]">
          <thead className="text-[9px] tracking-wider text-[#B6AA9A] uppercase">
            <tr>
              <th className="py-0.5 pr-2 font-black">Fighter</th>
              <th className="px-1 text-right font-black">Runs</th>
              <th className="px-1 text-right font-black">Wins</th>
              <th className="px-1 text-right font-black">Combo</th>
              <th className="px-1 text-right font-black">Wave</th>
              <th className="pl-1 text-right font-black">Score</th>
            </tr>
          </thead>
          <tbody className="font-mono-num">
            {played.map((f) => (
              <tr key={f.id} className="border-t border-[#F8F4EC]/8">
                <td className="py-1 pr-2 font-sans font-bold">{name(f.id)}</td>
                <td className="px-1 text-right">{f.runs}</td>
                <td className="px-1 text-right text-[#4ADE80]">{f.wins}</td>
                <td className="px-1 text-right text-[#38BDF8]">{f.bestCombo}</td>
                <td className="px-1 text-right text-[#FACC15]">{f.bestWave}</td>
                <td className="pl-1 text-right">{n(f.bestScore)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Head>
        Arcade bosses · {s.arcade.wins}/{s.arcade.fights} won · cleared {s.arcade.cleared}x
      </Head>
      <div className="space-y-1">
        {ARCADE_BOSS_IDS.map((id, i) => {
          const b = getArcadeBossProfile(id)!;
          const w = s.arcade.bossWins[id] ?? 0;
          const best = s.arcade.bossBest[id];
          return (
            <div key={id} className="flex items-center justify-between gap-2 border border-[#F8F4EC]/10 bg-[#1D1916] px-2 py-1 text-[11px]">
              <span className="truncate">
                <span className="font-mono-num mr-1 text-[#DC2626]">{i + 1}</span>
                {b.name}
              </span>
              <span className="font-mono-num shrink-0 text-right text-[10px]">
                {w > 0 ? (
                  <>
                    <span className="font-black text-[#4ADE80]">✔ {w}x</span>
                    {best && best.time > 0 && <span className="text-[#B6AA9A]"> · fastest {fmtTime(best.time)} · took {n(best.taken)} dmg</span>}
                  </>
                ) : (
                  <span className="text-[#B6AA9A]">not yet</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Fun({ s }: { s: LifetimeRecord }) {
  const t = s.tot;
  return (
    <Grid>
      <Tile label="Pots smashed" value={n(t.pots)} color="#F97316" />
      <Tile label="Props smashed" value={n(t.props)} color="#FACC15" />
      <Tile label="Haystacks blown" value={n(t.haystacks)} color="#FDE047" />
      <Tile label="Chai sipped" value={n(t.chai)} color="#4ADE80" />
      <Tile label="Coconuts grabbed" value={n(t.coconuts)} color="#84CC16" />
      <Tile label="Cousins rickshawed" value={n(s.rickshawed)} color="#38BDF8" />
      <Tile label="Sheep headbutts" value={n(t.sheep)} color="#F8F4EC" />
    </Grid>
  );
}

function Runs({ s }: { s: LifetimeRecord }) {
  const roster = createStarterRoster();
  const name = (id: string) => nick(roster.find((f) => f.id === id)?.name ?? id);
  if (s.history.length === 0) return <div className="text-sm text-[#B6AA9A]">No runs yet. Play a round and it shows up here.</div>;
  const waves = s.history.filter((h) => h.mode === 'endless').map((h) => h.wave).reverse();
  const maxWave = Math.max(1, ...waves);
  return (
    <>
      {waves.length > 1 && (
        <>
          <Head>Endless waves, oldest to newest</Head>
          <div className="flex h-14 items-end gap-1 border border-[#F8F4EC]/10 bg-[#1D1916] p-1.5">
            {waves.map((w, i) => (
              <div key={i} className="flex-1 bg-[#F59E0B]" style={{ height: `${Math.max(8, (w / maxWave) * 100)}%` }} title={`Wave ${w}`} />
            ))}
          </div>
        </>
      )}
      <Head>Last {s.history.length} games</Head>
      <div className="space-y-1">
        {s.history.map((h, i) => (
          <div key={i} className="flex items-center justify-between gap-2 border border-[#F8F4EC]/10 bg-[#1D1916] px-2 py-1 text-[11px]">
            <span className="truncate">
              <span className={h.victory ? 'font-black text-[#4ADE80]' : 'font-black text-[#F87171]'}>{h.victory ? 'W' : 'L'}</span>{' '}
              <span className="font-bold capitalize">{h.mode === 'arcade' && h.boss ? (getArcadeBossProfile(h.boss)?.name ?? 'Arcade') : h.mode}</span>{' '}
              <span className="text-[#B6AA9A]">{h.ids.map(name).join(' + ')}</span>
            </span>
            <span className="font-mono-num shrink-0 text-[#FACC15]">{h.mode === 'endless' ? `wave ${h.wave} · ${n(h.score)}` : h.mode === 'arcade' ? '' : n(h.score)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Lifetime numbers in five short tabs so nothing is crowded */
export function StatsPanel() {
  const s = useStats();
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <div className="text-[#F8F4EC]">
      <div className="mb-2 flex gap-1">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-9 flex-1 text-[10px] font-black tracking-wider uppercase ${tab === id ? 'bg-[#F59E0B] text-[#141210]' : 'bg-[#26211D] text-[#B6AA9A]'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview s={s} />}
      {tab === 'skill' && <Skill s={s} />}
      {tab === 'fighters' && <Fighters s={s} />}
      {tab === 'fun' && <Fun s={s} />}
      {tab === 'runs' && <Runs s={s} />}
    </div>
  );
}
