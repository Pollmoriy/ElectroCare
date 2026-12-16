import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { addDays, formatLongDate, isSameDay, startOfDay } from './format';

interface Props {
  value: Date;
  onChange: (day: Date) => void;
}

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/**
 * Кнопка с датой + свой календарик (не зависит от встроенного выбора даты браузера).
 * Месяц и год переключаются списками — можно сразу перейти на любую дату.
 */
export default function DatePicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const root = useRef<HTMLDivElement>(null);

  // при открытии показываем месяц выбранной даты
  useEffect(() => {
    if (open) setMonth(new Date(value.getFullYear(), value.getMonth(), 1));
  }, [open, value]);

  // закрытие по клику вне календаря и по Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // 6 недель по 7 дней, неделя начинается с понедельника
  const cells = useMemo(() => {
    const offset = (month.getDay() + 6) % 7;
    const first = addDays(month, -offset);
    return Array.from({ length: 42 }, (_, i) => addDays(first, i));
  }, [month]);

  const today = startOfDay(new Date());
  const thisYear = today.getFullYear();
  const years = Array.from({ length: 11 }, (_, i) => thisYear - 7 + i); // с запасом в прошлое и немного вперёд
  if (!years.includes(month.getFullYear())) years.push(month.getFullYear());
  years.sort((a, b) => a - b);

  const pick = (d: Date) => {
    onChange(startOfDay(d));
    setOpen(false);
  };

  return (
    <div className="dash-datepicker" ref={root}>
      <button className="dash-date-label" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <CalendarDays size={20} />
        <span>{formatLongDate(value)}</span>
      </button>

      {open && (
        <div className="dash-cal" role="dialog" aria-label="Выбор даты">
          <div className="dash-cal-head">
            <button className="dash-icon-btn" aria-label="Предыдущий месяц" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
              ‹
            </button>
            <select aria-label="Месяц" value={month.getMonth()} onChange={(e) => setMonth(new Date(month.getFullYear(), Number(e.target.value), 1))}>
              {MONTHS.map((m, i) => (
                <option key={m} value={i}>
                  {m}
                </option>
              ))}
            </select>
            <select aria-label="Год" value={month.getFullYear()} onChange={(e) => setMonth(new Date(Number(e.target.value), month.getMonth(), 1))}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button className="dash-icon-btn" aria-label="Следующий месяц" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
              ›
            </button>
          </div>

          <div className="dash-cal-grid">
            {WEEKDAYS.map((w) => (
              <span key={w} className="dash-cal-wd">
                {w}
              </span>
            ))}
            {cells.map((d) => {
              const cls = [
                'dash-cal-day',
                d.getMonth() !== month.getMonth() ? 'is-out' : '',
                isSameDay(d, today) ? 'is-today' : '',
                isSameDay(d, value) ? 'is-selected' : '',
              ].join(' ');
              return (
                <button key={d.getTime()} className={cls} onClick={() => pick(d)}>
                  {d.getDate()}
                </button>
              );
            })}
          </div>

          <button className="dash-cal-today" onClick={() => pick(today)}>
            Сегодня
          </button>
        </div>
      )}
    </div>
  );
}
