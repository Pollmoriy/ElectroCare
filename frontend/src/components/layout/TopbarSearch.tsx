import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_URL } from '../../services/api';
import './Topbar.css';

// Поиск пациентов в верхней панели: показывает совпадения по ходу набора, по клику открывает карточку пациента.

interface PatientHit {
  id: number;
  fullName: string;
  birthDate: string; // «1985-05-12»
  course: { status: string; completedProcedures: number; totalProcedures: number } | null;
}

const MAX_RESULTS = 8;

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const ruDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

/** Все слова запроса должны встретиться в ФИО или дате рождения (12.05.1985, 1985, 12.05). */
function search(list: PatientHit[], query: string): PatientHit[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return list
    .map((p) => {
      const name = norm(p.fullName);
      const hay = `${name} ${ruDate(p.birthDate)} ${p.birthDate.slice(0, 10)}`;
      if (!words.every((w) => hay.includes(w))) return null;
      // фамилия, начинающаяся с запроса, — выше в списке
      const score = name.startsWith(words[0]) ? 0 : name.split(' ').some((part) => part.startsWith(words[0])) ? 1 : 2;
      return { p, score };
    })
    .filter((x): x is { p: PatientHit; score: number } => x !== null)
    .sort((a, b) => a.score - b.score || a.p.fullName.localeCompare(b.p.fullName, 'ru'))
    .slice(0, MAX_RESULTS)
    .map((x) => x.p);
}

function courseLabel(c: PatientHit['course']): string {
  if (!c) return 'без курса';
  if (c.status === 'COMPLETED') return `курс завершён · ${c.completedProcedures} из ${c.totalProcedures}`;
  if (c.status === 'CANCELED') return 'курс отменён';
  return `курс: ${c.completedProcedures} из ${c.totalProcedures}`;
}

export default function TopbarSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [patients, setPatients] = useState<PatientHit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Список подгружаем при фокусе — всегда свежий, и поиск после этого мгновенный
  const loadPatients = async () => {
    try {
      const res = await fetch(`${API_URL}/patients`);
      if (!res.ok) throw new Error();
      setPatients((await res.json()) as PatientHit[]);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  const results = useMemo(() => (patients ? search(patients, query) : []), [patients, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const pick = (p: PatientHit) => {
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    navigate(`/patients?open=${p.id}`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      pick(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const hasQuery = query.trim() !== '';

  return (
    <div className="tsearch" ref={rootRef}>
      <div className="topbar-search">
        <Search size={16} />
        <input
          ref={inputRef}
          value={query}
          placeholder="Поиск по пациентам…"
          aria-label="Поиск по пациентам"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
            if (patients === null && !failed) void loadPatients(); // на случай, если фокус не сработал
          }}
          onFocus={() => {
            setOpen(true);
            void loadPatients();
          }}
          onKeyDown={onKeyDown}
        />
        {query && (
          <button
            className="tsearch-clear"
            aria-label="Очистить поиск"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && hasQuery && (
        <div className="tsearch-panel card" role="listbox">
          {failed && <div className="tsearch-empty">Не удалось загрузить пациентов. Проверьте, что сервер запущен.</div>}
          {!failed && patients === null && <div className="tsearch-empty">Загрузка…</div>}
          {!failed && patients !== null && results.length === 0 && (
            <div className="tsearch-empty">Никого не найдено</div>
          )}
          {results.map((p, i) => (
            <button
              key={p.id}
              role="option"
              aria-selected={i === active}
              className={`tsearch-item${i === active ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(p)}
            >
              <strong>{p.fullName}</strong>
              <span>
                {ruDate(p.birthDate)} · {courseLabel(p.course)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
