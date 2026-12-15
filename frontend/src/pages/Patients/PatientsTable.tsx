import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, MoreHorizontal, Pencil, Trash2, UserRound } from 'lucide-react';
import { courseLabel, formatBirthDate, formatDate, progressPercent } from './format';
import type { PatientListItem } from './types';

interface Props {
  patients: PatientListItem[]; // уже отфильтрованные
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  onOpen: (id: number) => void;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
}

export default function PatientsTable({ patients, page, pageSize, onPage, onOpen, onEdit, onDelete }: Props) {
  const [menuId, setMenuId] = useState<number | null>(null);

  // меню «⋯» закрывается по клику в любое другое место
  useEffect(() => {
    if (menuId === null) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  const pages = Math.max(1, Math.ceil(patients.length / pageSize));
  const from = patients.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(patients.length, page * pageSize);
  const rows = patients.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="pat-table-card card">
      <table className="pat-table">
        <thead>
          <tr>
            <th>Пациент</th>
            <th>Дата рождения</th>
            <th>Активный курс</th>
            <th>Прогресс</th>
            <th>Последняя процедура</th>
            <th aria-label="Действия" />
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const label = courseLabel(p.course);
            const done = p.course?.status === 'COMPLETED';
            return (
              <tr key={p.id} className="pat-row" onClick={() => onOpen(p.id)}>
                <td className="pat-cell-name">{p.fullName}</td>
                <td>{formatBirthDate(p.birthDate)}</td>
                <td className={label.tone === 'muted' ? 'pat-muted' : undefined}>{label.text}</td>
                <td>
                  {p.course ? (
                    <div className="pat-progress">
                      <span className="pat-progress-num">
                        {p.course.completedProcedures} / {p.course.totalProcedures}
                      </span>
                      <span className="pat-bar" aria-hidden>
                        <span className={`pat-bar-fill${done ? ' is-done' : ''}`} style={{ width: `${progressPercent(p.course)}%` }} />
                      </span>
                    </div>
                  ) : (
                    <span className="pat-muted">—</span>
                  )}
                </td>
                <td>{formatDate(p.lastProcedureAt)}</td>
                <td className="pat-cell-menu" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="pat-icon-btn"
                    aria-label={`Действия: ${p.fullName}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuId(menuId === p.id ? null : p.id);
                    }}
                  >
                    <MoreHorizontal size={22} />
                  </button>
                  {menuId === p.id && (
                    <div className="pat-menu" role="menu">
                      <button role="menuitem" onClick={() => onOpen(p.id)}>
                        <UserRound size={18} /> Открыть карточку
                      </button>
                      <button role="menuitem" onClick={() => onEdit(p.id)}>
                        <Pencil size={18} /> Редактировать
                      </button>
                      <button role="menuitem" className="is-danger" onClick={() => onDelete(p.id)}>
                        <Trash2 size={18} /> Удалить
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="pat-table-foot">
        <span className="pat-muted">
          {patients.length === 0 ? 'Нет пациентов' : `Показано ${from}–${to} из ${patients.length}`}
        </span>
        {pages > 1 && (
          <div className="pat-pager">
            <button className="pat-page-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Предыдущая страница">
              <ChevronLeft size={20} />
            </button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button key={n} className={`pat-page-btn${n === page ? ' is-active' : ''}`} onClick={() => onPage(n)}>
                {n}
              </button>
            ))}
            <button className="pat-page-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Следующая страница">
              <ChevronRight size={20} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
