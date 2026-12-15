import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, Cpu, Pencil, Plus, Trash2 } from 'lucide-react';
import { ageText, formatBirthDate, formatDateTime, formatMa, paramsText, proceduresText, progressPercent } from './format';
import { patientsApi } from './patientsApi';
import PatientFormModal from './PatientFormModal';
import CourseFormModal from './CourseFormModal';
import ConfirmModal from './ConfirmModal';
import DeletePatientModal from './DeletePatientModal';
import type { CourseDto, PatientCard } from './types';

interface Props {
  patientId: number;
  onBack: () => void;
  /** Данные пациента изменились — страница обновляет список. */
  onChanged: () => void;
  /** Пациент удалён. */
  onDeleted: () => void;
}

type Dialog = null | 'edit' | 'course-new' | 'course-edit' | 'course-cancel' | 'delete';

const courseStatusText = (c: CourseDto) =>
  c.status === 'COMPLETED' ? 'Завершён' : c.status === 'CANCELED' ? 'Прекращён' : 'Идёт';

export default function PatientCardView({ patientId, onBack, onChanged, onDeleted }: Props) {
  const [card, setCard] = useState<PatientCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = useCallback(async () => {
    try {
      setCard(await patientsApi.get(patientId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить карточку');
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** После сохранения в любом окне: закрыть окно, показать свежие данные, обновить список. */
  const saved = (next: PatientCard) => {
    setCard(next);
    setDialog(null);
    onChanged();
  };

  if (error && !card) {
    return (
      <div>
        <button className="pat-back" onClick={onBack}>
          <ArrowLeft size={20} /> К списку пациентов
        </button>
        <div className="pat-banner pat-banner-error">{error}</div>
      </div>
    );
  }
  if (!card) return <p className="pat-muted">Загрузка…</p>;

  const course = card.activeCourse;
  const left = course ? course.totalProcedures - course.completedProcedures : 0;
  const lastCourse = card.pastCourses[0];

  return (
    <div>
      <button className="pat-back" onClick={onBack}>
        <ArrowLeft size={20} /> К списку пациентов
      </button>

      <div className="pat-card-head">
        <div>
          <h1 className="page-title">{card.fullName}</h1>
          <p className="page-subtitle">
            {formatBirthDate(card.birthDate)} · {ageText(card.age)}
          </p>
        </div>
        <div className="pat-head-actions">
          <button className="btn" onClick={() => setDialog('edit')}>
            <Pencil size={18} /> Редактировать
          </button>
          <button className="btn pat-btn-danger-outline" onClick={() => setDialog('delete')}>
            <Trash2 size={18} /> Удалить
          </button>
        </div>
      </div>

      <div className="pat-card-grid">
        <div className="pat-col">
          {/* ---------- курс ---------- */}
          <section className="card pat-block">
            <h2>Курс процедур</h2>
            {course ? (
              <>
                <div className="pat-course-top">
                  <span className="pat-course-name">{course.name}</span>
                  <span className="badge badge-blue">{courseStatusText(course)}</span>
                </div>
                <div className="pat-progress pat-progress-big">
                  <span className="pat-progress-num">
                    {course.completedProcedures} из {course.totalProcedures}
                  </span>
                  <span className="pat-bar" aria-hidden>
                    <span className="pat-bar-fill" style={{ width: `${progressPercent(course)}%` }} />
                  </span>
                </div>
                <dl className="pat-facts">
                  <dt>Всего процедур</dt>
                  <dd>{course.totalProcedures}</dd>
                  <dt>Выполнено</dt>
                  <dd>{course.completedProcedures}</dd>
                  <dt>Осталось</dt>
                  <dd>{left}</dd>
                  <dt>Ток</dt>
                  <dd>{formatMa(course.currentMa)} мА</dd>
                  <dt>Диапазон</dt>
                  <dd>
                    {course.freqMinHz}–{course.freqMaxHz} Гц
                  </dd>
                  <dt>Время процедуры</dt>
                  <dd>{course.durationMin} мин</dd>
                </dl>
                <div className="pat-block-actions">
                  <button className="btn" onClick={() => setDialog('course-edit')}>
                    <Pencil size={18} /> Изменить
                  </button>
                  <button className="btn" onClick={() => setDialog('course-cancel')}>
                    Прекратить курс
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="pat-muted pat-empty-text">
                  {lastCourse
                    ? `Последний курс: ${courseStatusText(lastCourse).toLowerCase()} (${lastCourse.completedProcedures} из ${lastCourse.totalProcedures}). Активного курса нет.`
                    : 'Курс процедур не назначен.'}
                </p>
                <div className="pat-block-actions">
                  <button className="btn btn-primary" onClick={() => setDialog('course-new')}>
                    <Plus size={18} /> Назначить курс
                  </button>
                </div>
              </>
            )}
          </section>

          {/* ---------- ближайшие записи ---------- */}
          <section className="card pat-block">
            <h2>Ближайшие записи</h2>
            {card.upcoming.length === 0 ? (
              <p className="pat-muted pat-empty-text">Записей нет. Записать пациента можно в разделе «Расписание».</p>
            ) : (
              <ul className="pat-list">
                {card.upcoming.map((u) => (
                  <li key={u.id}>
                    <CalendarClock size={20} className="pat-list-icon" />
                    <div>
                      <div className="pat-list-main">{formatDateTime(u.startsAt)}</div>
                      <div className="pat-muted">
                        {u.room} · {u.procedureNumber}-я из {u.totalProcedures}
                        {u.device ? ` · ${u.device.code}` : ''}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ---------- оборудование ---------- */}
          <section className="card pat-block">
            <h2>Связанное оборудование</h2>
            {card.devices.length === 0 ? (
              <p className="pat-muted pat-empty-text">Пациент ещё не работал ни с одним аппаратом.</p>
            ) : (
              <ul className="pat-list">
                {card.devices.map((d) => (
                  <li key={d.id}>
                    <Cpu size={20} className="pat-list-icon" />
                    <div>
                      <div className="pat-list-main">
                        {d.name} <span className="pat-muted">({d.code})</span>
                      </div>
                      <div className="pat-muted">
                        {d.room ?? 'Кабинет не указан'}
                        {d.current ? ' · назначен сейчас' : ''}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="pat-col">
          {/* ---------- история ---------- */}
          <section className="card pat-block">
            <h2>История процедур</h2>
            {card.history.length === 0 ? (
              <p className="pat-muted pat-empty-text">Проведённых процедур пока нет.</p>
            ) : (
              <div className="pat-history-wrap">
                <table className="pat-table pat-history">
                  <thead>
                    <tr>
                      <th>Дата и время</th>
                      <th>№</th>
                      <th>Аппарат</th>
                      <th>Параметры</th>
                      <th>Результат</th>
                    </tr>
                  </thead>
                  <tbody>
                    {card.history.map((h) => (
                      <tr key={h.id}>
                        <td>{formatDateTime(h.startedAt ?? h.endedAt)}</td>
                        <td>{h.procedureNumber ?? '—'}</td>
                        <td>
                          {h.device.code}
                          {h.room ? <span className="pat-muted"> · {h.room}</span> : null}
                        </td>
                        <td>{paramsText({ currentMa: h.currentMa, freqMinHz: h.freqMinHz, freqMaxHz: h.freqMaxHz, durationMin: Math.round(h.durationSec / 60) })}</td>
                        <td>
                          {h.status === 'COMPLETED' ? (
                            <span className="badge badge-green">Завершено</span>
                          ) : (
                            <span className="badge badge-red">Остановлено</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {card.pastCourses.length > 0 && (
            <section className="card pat-block">
              <h2>Предыдущие курсы</h2>
              <ul className="pat-list">
                {card.pastCourses.map((c) => (
                  <li key={c.id}>
                    <div>
                      <div className="pat-list-main">
                        {c.name} · {proceduresText(c.completedProcedures)} из {c.totalProcedures}
                      </div>
                      <div className="pat-muted">
                        {courseStatusText(c)} · {paramsText(c)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {dialog === 'edit' && <PatientFormModal patient={card} onClose={() => setDialog(null)} onSaved={saved} />}
      {dialog === 'course-new' && <CourseFormModal patientId={card.id} onClose={() => setDialog(null)} onSaved={saved} />}
      {dialog === 'course-edit' && course && (
        <CourseFormModal patientId={card.id} course={course} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog === 'course-cancel' && course && (
        <ConfirmModal
          title="Прекратить курс?"
          confirmText="Прекратить курс"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => saved(await patientsApi.cancelCourse(card.id, course.id))}
        >
          <p className="pat-confirm-text">
            Курс «{course.name}» ({course.completedProcedures} из {course.totalProcedures}) будет прекращён досрочно.
            История выполненных процедур сохранится.
          </p>
        </ConfirmModal>
      )}
      {dialog === 'delete' && (
        <DeletePatientModal
          patientId={card.id}
          patientName={card.fullName}
          onClose={() => setDialog(null)}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}
