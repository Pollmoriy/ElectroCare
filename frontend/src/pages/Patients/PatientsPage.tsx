import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { usePatients } from './usePatients';
import PatientsTable from './PatientsTable';
import PatientCardView from './PatientCardView';
import PatientFormModal from './PatientFormModal';
import DeletePatientModal from './DeletePatientModal';
import { formatBirthDate } from './format';
import { patientsApi } from './patientsApi';
import type { PatientCard, PatientListItem } from './types';
import './PatientsPage.css';

type Filter = 'all' | 'active' | 'finished' | 'none';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Все пациенты' },
  { key: 'active', label: 'Активные' },
  { key: 'finished', label: 'Завершённые' },
  { key: 'none', label: 'Без курса' },
];

const PAGE_SIZE = 10;

function matchesFilter(p: PatientListItem, f: Filter): boolean {
  const status = p.course?.status;
  if (f === 'active') return status === 'ACTIVE';
  if (f === 'finished') return status === 'COMPLETED' || status === 'CANCELED';
  if (f === 'none') return !p.course;
  return true;
}

type Modal = null | { type: 'create' } | { type: 'edit'; card: PatientCard } | { type: 'delete'; id: number; name: string };

export default function PatientsPage() {
  const { patients, loading, error, reload } = usePatients();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();
  const [openId, setOpenId] = useState<number | null>(null); // открытая карточка

  // Поиск в верхней панели ведёт сюда: /patients?open=ID → сразу открываем карточку этого пациента
  const openParam = Number(searchParams.get('open')) || null;
  useEffect(() => {
    if (openParam === null) return;
    setOpenId(openParam);
    setSearchParams({}, { replace: true }); // чтобы «Назад» из карточки не открывал её заново
  }, [openParam, setSearchParams]);
  const [modal, setModal] = useState<Modal>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients.filter(
      (p) =>
        matchesFilter(p, filter) &&
        (q === '' || p.fullName.toLowerCase().includes(q) || formatBirthDate(p.birthDate).includes(q)),
    );
  }, [patients, filter, query]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: patients.length, active: 0, finished: 0, none: 0 };
    for (const p of patients) {
      if (matchesFilter(p, 'active')) c.active += 1;
      if (matchesFilter(p, 'finished')) c.finished += 1;
      if (matchesFilter(p, 'none')) c.none += 1;
    }
    return c;
  }, [patients]);

  // если страница после фильтрации «ушла за край» — возвращаемся
  const lastPage = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);

  function showNotice(text: string) {
    setNotice(text);
    setTimeout(() => setNotice(null), 4000);
  }

  async function openEdit(id: number) {
    setActionError(null);
    try {
      setModal({ type: 'edit', card: await patientsApi.get(id) });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Не удалось открыть данные пациента');
    }
  }

  // ---------- карточка пациента ----------
  if (openId !== null) {
    return (
      <div className="pat-page">
        <PatientCardView
          patientId={openId}
          onBack={() => setOpenId(null)}
          onChanged={() => void reload()}
          onDeleted={() => {
            setOpenId(null);
            void reload();
            showNotice('Пациент удалён');
          }}
        />
        {notice && <div className="pat-banner pat-banner-ok">{notice}</div>}
      </div>
    );
  }

  // ---------- список ----------
  return (
    <div className="pat-page">
      <div className="pat-head">
        <div>
          <h1 className="page-title">Пациенты</h1>
          <p className="page-subtitle">Общая база пациентов и их курсов лечения</p>
        </div>
        <button className="btn btn-primary pat-add" onClick={() => setModal({ type: 'create' })}>
          <Plus size={20} /> Добавить пациента
        </button>
      </div>

      <div className="pat-toolbar">
        <div className="pat-seg" role="tablist" aria-label="Фильтр пациентов">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              role="tab"
              aria-selected={filter === f.key}
              className={filter === f.key ? 'is-active' : undefined}
              onClick={() => {
                setFilter(f.key);
                setPage(1);
              }}
            >
              {f.label} <span className="pat-count">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <label className="pat-search">
          <Search size={20} />
          <input
            placeholder="Поиск по ФИО или дате рождения"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      {notice && <div className="pat-banner pat-banner-ok">{notice}</div>}
      {(error || actionError) && <div className="pat-banner pat-banner-error">{error ?? actionError}</div>}

      {loading ? (
        <p className="pat-muted">Загрузка…</p>
      ) : patients.length === 0 && !error ? (
        <div className="card pat-empty">
          <p>В базе пока нет пациентов.</p>
          <button className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>
            <Plus size={20} /> Добавить первого пациента
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="card pat-empty">
          <p>Никого не найдено. Измените поиск или фильтр.</p>
        </div>
      ) : (
        <PatientsTable
          patients={visible}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onPage={setPage}
          onOpen={setOpenId}
          onEdit={(id) => void openEdit(id)}
          onDelete={(id) => {
            const p = patients.find((x) => x.id === id);
            if (p) setModal({ type: 'delete', id, name: p.fullName });
          }}
        />
      )}

      {modal?.type === 'create' && (
        <PatientFormModal
          onClose={() => setModal(null)}
          onSaved={(card) => {
            setModal(null);
            void reload();
            showNotice(`Пациент добавлен: ${card.fullName}`);
            setOpenId(card.id);
          }}
        />
      )}
      {modal?.type === 'edit' && (
        <PatientFormModal
          patient={modal.card}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            void reload();
            showNotice('Изменения сохранены');
          }}
        />
      )}
      {modal?.type === 'delete' && (
        <DeletePatientModal
          patientId={modal.id}
          patientName={modal.name}
          onClose={() => setModal(null)}
          onDeleted={() => {
            setModal(null);
            void reload();
            showNotice('Пациент удалён');
          }}
        />
      )}
    </div>
  );
}
