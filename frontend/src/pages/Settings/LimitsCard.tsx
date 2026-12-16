import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { settingsApi } from './settingsApi';
import type { Limits, SettingsData } from './types';

interface Props {
  data: SettingsData;
  onSaved: (d: SettingsData) => void;
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));
const show = (n: number) => String(n).replace('.', ',');

/** Проверка введённого. Возвращает текст ошибки или готовые пределы. */
function parse(d: Draft, hard: Limits): string | Limits {
  const l: Limits = {
    minCurrentMa: num(d.minMa),
    maxCurrentMa: num(d.maxMa),
    minDurationMin: num(d.minMin),
    maxDurationMin: num(d.maxMin),
  };
  if (Object.values(l).some((n) => !Number.isFinite(n))) return 'Заполните все четыре поля числами';
  if (l.minCurrentMa < hard.minCurrentMa || l.maxCurrentMa > hard.maxCurrentMa) {
    return `Ток можно ограничить только в пределах ${show(hard.minCurrentMa)}–${hard.maxCurrentMa} мА`;
  }
  if (l.minCurrentMa >= l.maxCurrentMa) return 'Минимальный ток должен быть меньше максимального';
  if (!Number.isInteger(l.minDurationMin) || !Number.isInteger(l.maxDurationMin)) return 'Время задаётся целым числом минут';
  if (l.minDurationMin < hard.minDurationMin || l.maxDurationMin > hard.maxDurationMin) {
    return `Время можно ограничить только в пределах ${hard.minDurationMin}–${hard.maxDurationMin} минут`;
  }
  if (l.minDurationMin > l.maxDurationMin) return 'Минимальное время не может быть больше максимального';
  return l;
}

interface Draft {
  minMa: string;
  maxMa: string;
  minMin: string;
  maxMin: string;
}

const toDraft = (l: Limits): Draft => ({
  minMa: show(l.minCurrentMa),
  maxMa: show(l.maxCurrentMa),
  minMin: String(l.minDurationMin),
  maxMin: String(l.maxDurationMin),
});

/** Положение отрезка «разрешено» на шкале аппарата, в процентах. */
const pct = (v: number, min: number, max: number) => Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100));

export default function LimitsCard({ data, onSaved }: Props) {
  const [draft, setDraft] = useState<Draft>(toDraft(data.limits));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // если данные обновились с сервера — подставляем их в поля
  useEffect(() => setDraft(toDraft(data.limits)), [data.limits]);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 3500);
    return () => clearTimeout(t);
  }, [saved]);

  const parsed = useMemo(() => parse(draft, data.hardLimits), [draft, data.hardLimits]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(data.limits));
  const isDefault = JSON.stringify(draft) === JSON.stringify(toDraft(data.defaultLimits));

  const set = (k: keyof Draft) => (e: { target: { value: string } }) => {
    setDraft({ ...draft, [k]: e.target.value });
    setError(null);
    setSaved(false);
  };

  const save = async () => {
    if (typeof parsed === 'string') return setError(parsed);
    setSaving(true);
    setError(null);
    try {
      onSaved(await settingsApi.saveLimits(parsed));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить');
    } finally {
      setSaving(false);
    }
  };

  const hard = data.hardLimits;
  const p = typeof parsed === 'string' ? null : parsed;

  return (
    <section className="card set-card set-limits">
      <header className="set-card-head">
        <span className="set-icon">
          <ShieldCheck size={22} />
        </span>
        <div>
          <h2>Допустимые значения для аппаратов</h2>
          <p>Приложение не позволит передать на аппарат ток или время за этими пределами</p>
        </div>
      </header>

      <div className="set-limit-group">
        <h3>Ток, мА</h3>
        <div className="set-limit-row">
          <label>
            От
            <input inputMode="decimal" value={draft.minMa} onChange={set('minMa')} />
          </label>
          <label>
            До
            <input inputMode="decimal" value={draft.maxMa} onChange={set('maxMa')} />
          </label>
          <div className="set-scale" aria-hidden="true">
            <div className="set-scale-track">
              {p && <div className="set-scale-range" style={{ left: `${pct(p.minCurrentMa, hard.minCurrentMa, hard.maxCurrentMa)}%`, right: `${100 - pct(p.maxCurrentMa, hard.minCurrentMa, hard.maxCurrentMa)}%` }} />}
            </div>
            <span>{show(hard.minCurrentMa)}</span>
            <span>{hard.maxCurrentMa}</span>
          </div>
        </div>
        <p className="set-hint">Аппаратный максимум - {hard.maxCurrentMa} мА, выше задать нельзя.</p>
      </div>

      <div className="set-limit-group">
        <h3>Таймер процедуры, мин</h3>
        <div className="set-limit-row">
          <label>
            От
            <input inputMode="numeric" value={draft.minMin} onChange={set('minMin')} />
          </label>
          <label>
            До
            <input inputMode="numeric" value={draft.maxMin} onChange={set('maxMin')} />
          </label>
          <div className="set-scale" aria-hidden="true">
            <div className="set-scale-track">
              {p && <div className="set-scale-range" style={{ left: `${pct(p.minDurationMin, hard.minDurationMin, hard.maxDurationMin)}%`, right: `${100 - pct(p.maxDurationMin, hard.minDurationMin, hard.maxDurationMin)}%` }} />}
            </div>
            <span>{hard.minDurationMin}</span>
            <span>{hard.maxDurationMin}</span>
          </div>
        </div>
        <p className="set-hint">Аппаратный максимум - {hard.maxDurationMin} минут.</p>
      </div>

      <p className="set-hint">
        Пределы проверяются при запуске процедуры на странице «Устройства» и при назначении курса. Уже назначенные курсы не меняются автоматически.
      </p>

      {data.outOfRangeCourses > 0 && (
        <div className="set-warn" role="status">
          <AlertTriangle size={20} />
          <span>
            У активных курсов ({data.outOfRangeCourses}) параметры не укладываются в текущие пределы. Процедуры по ним не запустятся, пока врач не изменит курс в карточке пациента.
          </span>
        </div>
      )}

      {error && (
        <div className="set-error" role="alert">
          {error}
        </div>
      )}
      {typeof parsed === 'string' && dirty && !error && <div className="set-error-soft">{parsed}</div>}
      {saved && (
        <div className="set-ok" role="status">
          Пределы сохранены
        </div>
      )}

      <div className="set-actions">
        <button
          className="btn"
          onClick={() => {
            setDraft(toDraft(data.defaultLimits));
            setError(null);
            setSaved(false);
          }}
          disabled={isDefault}
        >
          По умолчанию
        </button>
        <button className="btn btn-primary" onClick={save} disabled={!dirty || saving || typeof parsed === 'string'}>
          {saving ? 'Сохранение…' : 'Сохранить пределы'}
        </button>
      </div>
    </section>
  );
}
