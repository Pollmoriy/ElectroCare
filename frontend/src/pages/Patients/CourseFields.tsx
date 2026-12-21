import type { CourseBody, CourseDto } from './types';

// Поля курса: количество процедур и параметры. Используются в окнах «Добавить пациента» и «Курс».

export interface CourseValues {
  total: string;
  ma: string;
  freqMin: string;
  freqMax: string;
  minutes: string;
}

/** Значения по умолчанию — как на макете */
export const DEFAULT_COURSE: CourseValues = { total: '10', ma: '5', freqMin: '15', freqMax: '30', minutes: '15' };

export const courseToValues = (c: CourseDto): CourseValues => ({
  total: String(c.totalProcedures),
  ma: String(c.currentMa),
  freqMin: String(c.freqMinHz),
  freqMax: String(c.freqMaxHz),
  minutes: String(c.durationMin),
});

const num = (s: string) => Number(s.trim().replace(',', '.'));

/** Строки из полей → числа для отправки на сервер (ошибки значений проверит сервер). */
export function valuesToBody(v: CourseValues): CourseBody {
  return {
    totalProcedures: num(v.total),
    currentMa: num(v.ma),
    freqMinHz: num(v.freqMin),
    freqMaxHz: num(v.freqMax),
    durationMin: num(v.minutes),
  };
}

export function courseFieldsFilled(v: CourseValues): boolean {
  return Object.values(v).every((x) => x.trim() !== '');
}

interface Props {
  values: CourseValues;
  onChange: (next: CourseValues) => void;
  /** Уже выполнено процедур — меньше этого число задать нельзя (при изменении курса). */
  minTotal?: number;
}

export default function CourseFields({ values, onChange, minTotal = 1 }: Props) {
  const set = (key: keyof CourseValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...values, [key]: e.target.value });

  return (
    <>
      <div className="pat-field">
        <label htmlFor="course-total">Количество процедур в курсе</label>
        <input
          id="course-total"
          className="pat-input"
          type="number"
          min={minTotal}
          max={100}
          value={values.total}
          onChange={set('total')}
        />
      </div>

      <div className="pat-subtitle">Параметры процедуры</div>
      <div className="pat-grid-2">
        <div className="pat-field">
          <label htmlFor="course-ma">Ток, мА (цель для врача)</label>
          <input id="course-ma" className="pat-input" inputMode="decimal" value={values.ma} onChange={set('ma')} />
        </div>
        <div className="pat-field">
          <label htmlFor="course-min">Время, мин</label>
          {/* Прибор умеет только эти значения — их выбирают кнопкой «Время» */}
          <select id="course-min" className="pat-input" value={values.minutes} onChange={set('minutes')}>
            {[10, 15, 20, 25, 30].map((m) => (
              <option key={m} value={String(m)}>
                {m} минут
              </option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}
