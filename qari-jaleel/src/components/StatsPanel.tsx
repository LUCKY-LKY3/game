import { useStats } from '../utils/stats';
import { createStarterRoster } from '../data/roster';
import { ARCADE_BOSS_IDS, getArcadeBossProfile } from '../data/arcadeBosses';

function fmtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${Math.floor(sec % 60)}s`;
}

/** Lifetime numbers: totals, bests, per-fighter plays, Arcade boss ladder */
export function StatsPanel() {
  const s = useStats();
  const roster = createStarterRoster();
  const maxRuns = Math.max(1, ...roster.map((f) => s.fighters[f.id]?.runs ?? 0));
  const tile = (label: string, value: string | number, color = '#F8F4EC') => (
    <div className="border border-[#F8F4EC]/10 bg-[#1D1916] px-2.5 py-1.5">
      <div className="text-[9px] font-black tracking-[0.14em] text-[#B6AA9A] uppercase">{label}</div>
      <div className="font-mono-num text-lg font-black" style={{ color }}>
        {value}
      </div>
    </div>
  );
  return (
    <div className="space-y-3 text-[#F8F4EC]">
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {tile('Runs played', s.runs)}
        {tile('Street wins', s.wins, '#4ADE80')}
        {tile('Cousins beaten', s.cousins.toLocaleString(), '#F59E0B')}
        {tile('Bosses beaten', s.bosses, '#EF4444')}
        {tile('Best combo', s.bestCombo, '#38BDF8')}
        {tile('Best Endless wave', s.bestWave, '#FACC15')}
        {tile('Best Endless score', s.bestEndlessScore.toLocaleString(), '#FACC15')}
        {tile('Time played', fmtTime(s.timeSec))}
      </div>
      <div>
        <div className="mb-1 text-[10px] font-black tracking-[0.16em] text-[#F59E0B] uppercase">Fighters played</div>
        <div className="space-y-1">
          {roster.map((f) => {
            const r = s.fighters[f.id] ?? { runs: 0, wins: 0 };
            return (
              <div key={f.id} className="flex items-center gap-2 text-[11px]">
                <span className="w-28 shrink-0 truncate font-bold">{f.name.replace(/^.*'(.*)'.*$/, '$1')}</span>
                <div className="h-2 flex-1 bg-[#141210]">
                  <div className="h-full bg-[#F59E0B]" style={{ width: `${(r.runs / maxRuns) * 100}%` }} />
                </div>
                <span className="font-mono-num w-16 shrink-0 text-right text-[#B6AA9A]">
                  {r.runs} · {r.wins}W
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[10px] font-black tracking-[0.16em] text-[#F59E0B] uppercase">
          Arcade bosses · {s.arcade.wins}/{s.arcade.fights} fights won · ladder cleared {s.arcade.cleared}x
        </div>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {ARCADE_BOSS_IDS.map((id, i) => {
            const b = getArcadeBossProfile(id)!;
            const w = s.arcade.bossWins[id] ?? 0;
            return (
              <div key={id} className="flex items-center justify-between border border-[#F8F4EC]/10 bg-[#1D1916] px-2 py-1 text-[11px]">
                <span className="truncate">
                  <span className="font-mono-num mr-1 text-[#DC2626]">{i + 1}</span>
                  {b.name}
                </span>
                <span className={w > 0 ? 'font-black text-[#4ADE80]' : 'text-[#B6AA9A]'}>{w > 0 ? `✔ ${w}x` : 'not yet'}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
