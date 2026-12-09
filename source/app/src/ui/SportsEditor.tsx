import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { SkillLevel, Sport, SportPick } from '../lib/types';
import { Chip, Spinner } from './kit';
import { Icon } from './icons';

export const LEVELS: { value: SkillLevel; label: string }[] = [
  { value: 'new', label: 'New to it' }, { value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' }, { value: 'competitive', label: 'Competitive' }, { value: 'elite', label: 'Elite / pro' },
];

let sportsCache: Sport[] | null = null;
export function useSports() {
  const [sports, setSports] = useState<Sport[] | null>(sportsCache);
  useEffect(() => { if (!sportsCache) api.listSports().then((s) => { sportsCache = s; setSports(s); }); }, []);
  return sports;
}

export function SportsEditor({ value, onChange }: { value: SportPick[]; onChange: (v: SportPick[]) => void }) {
  const sports = useSports();
  if (!sports) return <Spinner label="Loading sports" />;
  const byId = new Map(sports.map((s) => [s.id, s]));
  const toggle = (id: string) => {
    if (value.some((p) => p.sport_id === id)) onChange(value.filter((p) => p.sport_id !== id).map((p, i, a) => ({ ...p, is_primary: a.some((x) => x.is_primary) ? p.is_primary : i === 0 })));
    else if (value.length < 10) onChange([...value, { sport_id: id, skill_level: 'beginner', positions: [], is_primary: value.length === 0 }]);
  };
  const update = (id: string, patch: Partial<SportPick>) => onChange(value.map((p) => (p.sport_id === id ? { ...p, ...patch } : patch.is_primary ? { ...p, is_primary: false } : p)));
  return (
    <div className="sports-editor">
      <div className="chips">{sports.map((s) => <Chip key={s.id} selected={value.some((p) => p.sport_id === s.id)} onClick={() => toggle(s.id)}>{s.name}</Chip>)}</div>
      {value.length ? (
        <ul className="picks">
          {value.map((p) => {
            const s = byId.get(p.sport_id);
            if (!s) return null;
            return (
              <li key={p.sport_id} className="pick">
                <div className="pick-head">
                  <strong>{s.name}</strong>
                  <button type="button" className={`primary-toggle${p.is_primary ? ' on' : ''}`} onClick={() => update(p.sport_id, { is_primary: true })} aria-pressed={p.is_primary}>
                    <Icon name="star" size={14} />{p.is_primary ? 'Main sport' : 'Make main'}
                  </button>
                </div>
                <label className="inline-field">Level
                  <select value={p.skill_level} onChange={(e) => update(p.sport_id, { skill_level: e.target.value as SkillLevel })}>
                    {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </label>
                {s.positions.length ? (
                  <div className="positions"><span className="muted small">Positions (up to 4)</span>
                    <div className="chips">{s.positions.map((pos) => {
                      const on = p.positions.includes(pos);
                      return <Chip key={pos} selected={on} disabled={!on && p.positions.length >= 4} onClick={() => update(p.sport_id, { positions: on ? p.positions.filter((x) => x !== pos) : [...p.positions, pos] })}>{pos}</Chip>;
                    })}</div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : <p className="muted small">Pick the sports you play or want to try. You can change these any time.</p>}
    </div>
  );
}

export const toPayload = (v: SportPick[]) => v.map(({ sport_id, skill_level, positions, is_primary }) => ({ sport_id, skill_level, positions, is_primary }));
