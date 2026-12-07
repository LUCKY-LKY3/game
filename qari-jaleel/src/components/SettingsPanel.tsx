import { useEffect, useState } from 'react';
import { updateSettings, useSettings, ButtonSize, GameSettings } from '../utils/settings';
import { fullscreenSupported, isFullscreen, toggleFullscreen } from '../utils/fullscreen';

type Tab = 'sound' | 'controls' | 'game' | 'view';
const TABS: [Tab, string][] = [
  ['sound', 'Sound'],
  ['controls', 'Controls'],
  ['game', 'Gameplay'],
  ['view', 'View'],
];

/** Settings in four short tabs so nothing needs scrolling on a phone */
export function SettingsPanel() {
  const s = useSettings();
  const [tab, setTab] = useState<Tab>('game');
  const [full, setFull] = useState(isFullscreen());
  useEffect(() => {
    const on = () => setFull(isFullscreen());
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const flip = (key: keyof GameSettings) => () => updateSettings({ [key]: !s[key] } as Partial<GameSettings>);

  return (
    <div className="mt-3 text-[#F8F4EC]">
      <div className="flex gap-1 border-b border-[#F8F4EC]/10 pb-2">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-10 flex-1 px-2 text-xs font-black uppercase tracking-wider transition-colors ${
              tab === id ? 'bg-[#F59E0B] text-[#141210]' : 'bg-[#26211D] text-[#B6AA9A] hover:text-[#F8F4EC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-3 landscape:grid-cols-2 short:gap-y-2">
        {tab === 'sound' && (
          <>
            <div className="col-span-full">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-[0.16em] text-[#B6AA9A]">
                <span>Music volume</span>
                <span className="font-mono-num text-[#FCD34D]">{Math.round(s.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(s.musicVolume * 100)}
                onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) / 100 })}
                className="mt-2 h-2 w-full cursor-pointer accent-[#F59E0B]"
                aria-label="Music volume"
              />
            </div>
            <Row label="Music">
              <Toggle on={!s.musicMuted} onLabel="On" offLabel="Muted" onClick={() => updateSettings({ musicMuted: !s.musicMuted })} />
            </Row>
            <Row label="Soundtrack">
              <Toggle on={(s.musicTrack ?? 'theme') === 'theme'} onLabel="Mohalla Theme" offLabel="Rain-Slicked" onClick={() => updateSettings({ musicTrack: (s.musicTrack ?? 'theme') === 'theme' ? 'mine' : 'theme' })} />
            </Row>
            <Row label="Village ambience">
              <Toggle on={s.ambientSound ?? true} onLabel="On" offLabel="Off" onClick={flip('ambientSound')} />
            </Row>
            <Row label="Vibration">
              <Toggle on={s.vibration} onLabel="On" offLabel="Off" onClick={flip('vibration')} />
            </Row>
            <Row label="Dhol beat bonus">
              <Toggle on={s.beatBonus} onLabel="On" offLabel="Off" onClick={flip('beatBonus')} />
            </Row>
          </>
        )}

        {tab === 'controls' && (
          <>
            <Row label="Touch button size">
              <Choice value={s.buttonSize} options={(['S', 'M', 'L'] as ButtonSize[]).map((z) => [z, z] as [ButtonSize, string])} onPick={(v) => updateSettings({ buttonSize: v })} />
            </Row>
            <Row label="Left-handed layout">
              <Toggle on={s.leftHanded} onLabel="On" offLabel="Off" onClick={flip('leftHanded')} />
            </Row>
            <Row label="Auto-aim strikes">
              <Toggle on={s.autoAim} onLabel="On" offLabel="Off" onClick={flip('autoAim')} />
            </Row>
            {fullscreenSupported() && (
              <Row label="Full screen">
                <Toggle on={full} onLabel="On" offLabel="Off" onClick={() => void toggleFullscreen()} />
              </Row>
            )}
          </>
        )}

        {tab === 'game' && (
          <>
            <Row label="Difficulty">
              <Choice
                value={s.difficulty}
                options={[['novice', 'Easy'], ['pehelwan', 'Normal'], ['grandmaster', 'Hard']]}
                onPick={(v) => updateSettings({ difficulty: v })}
              />
            </Row>
            <Row label="Game speed">
              <Choice
                value={String(s.gameSpeed ?? 0.85)}
                options={[['0.7', 'Chill'], ['0.85', 'Relaxed'], ['1', 'Original']]}
                onPick={(v) => updateSettings({ gameSpeed: Number(v) })}
              />
            </Row>
            <Row label="Immy wears boxers">
              <Toggle on={s.immyModest} onLabel="On" offLabel="Off" onClick={flip('immyModest')} />
            </Row>
          </>
        )}

        {tab === 'view' && (
          <>
            <Row label="Camera">
              <Choice value={s.camera} options={[['close', 'Close'], ['normal', 'Normal'], ['wide', 'Wide']]} onPick={(v) => updateSettings({ camera: v })} />
            </Row>
            <Row label="Screen shake">
              <Choice value={s.shake} options={[['off', 'Off'], ['low', 'Low'], ['normal', 'Normal']]} onPick={(v) => updateSettings({ shake: v })} />
            </Row>
            <Row label="Graphics (next match)">
              <Choice value={s.graphics ?? 'auto'} options={[['auto', 'Auto'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High']]} onPick={(v) => updateSettings({ graphics: v })} />
            </Row>
            <Row label="Battery saver (30 fps)">
              <Toggle on={s.batterySaver ?? false} onLabel="On" offLabel="Off" onClick={flip('batterySaver')} />
            </Row>
            <Row label="Damage numbers">
              <Toggle on={s.damageNumbers} onLabel="On" offLabel="Off" onClick={flip('damageNumbers')} />
            </Row>
            <Row label="Warning triangle">
              <Toggle on={s.warnShape} onLabel="On" offLabel="Off" onClick={flip('warnShape')} />
            </Row>
          </>
        )}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-black uppercase tracking-[0.14em] text-[#B6AA9A]">{label}</span>
      {children}
    </div>
  );
}

function Choice<T extends string>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="flex gap-1.5">
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          onClick={() => onPick(v)}
          className={`h-10 min-w-11 border px-2.5 text-xs font-black transition-colors ${
            value === v
              ? 'border-[#F59E0B] bg-[#F59E0B] text-[#141210]'
              : 'border-[#F8F4EC]/20 bg-[#26211D] text-[#F8F4EC] hover:border-[#F59E0B]'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, onLabel, offLabel, onClick }: { on: boolean; onLabel: string; offLabel: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-10 min-w-[5.5rem] border px-3 text-sm font-black transition-colors ${
        on ? 'border-[#4ADE80] bg-[#052E16] text-[#4ADE80]' : 'border-[#F8F4EC]/20 bg-[#26211D] text-[#B6AA9A]'
      }`}
    >
      {on ? onLabel : offLabel}
    </button>
  );
}
