import { Check, DoorOpen, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { roomsApi, type RoomInfo } from './roomsApi';
import './RoomsCard.css';

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  return `${n} ${m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many}`;
};

/** Кабинеты клиники: новые сразу появляются в «Расписании» и при добавлении аппарата. */
export default function RoomsCard() {
  const [rooms, setRooms] = useState<RoomInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRooms(await roomsApi.list());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить кабинеты');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Выполнить действие и обновить список; ошибка сервера показывается над списком. */
  const run = async (action: () => Promise<unknown>, onOk?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onOk?.();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось выполнить действие');
      setConfirmId(null);
    } finally {
      setBusy(false);
    }
  };

  const add = () =>
    run(
      () => roomsApi.create(newName),
      () => setNewName(''),
    );
  const save = (id: number) =>
    run(
      () => roomsApi.rename(id, editName),
      () => setEditId(null),
    );

  return (
    <section className="card set-card">
      <header className="set-card-head">
        <span className="set-icon">
          <DoorOpen size={22} />
        </span>
        <div>
          <h2>Кабинеты</h2>
          <p>Где проходят процедуры</p>
        </div>
      </header>

      {error && (
        <div className="set-error" role="alert">
          {error}
        </div>
      )}

      {rooms === null && !error && <p className="set-hint">Загрузка…</p>}
      {rooms?.length === 0 && <p className="set-hint">Кабинетов пока нет. Добавьте первый ниже.</p>}

      <ul className="room-list">
        {rooms?.map((r) => (
          <li key={r.id} className="room-row">
            {editId === r.id ? (
              <>
                <input
                  className="room-input"
                  value={editName}
                  maxLength={30}
                  autoFocus
                  aria-label="Название кабинета"
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void save(r.id);
                    if (e.key === 'Escape') setEditId(null);
                  }}
                />
                <button className="room-icon-btn room-ok" onClick={() => void save(r.id)} disabled={busy || !editName.trim()} aria-label="Сохранить">
                  <Check size={18} />
                </button>
                <button className="room-icon-btn" onClick={() => setEditId(null)} aria-label="Отмена">
                  <X size={18} />
                </button>
              </>
            ) : (
              <>
                <div className="room-info">
                  <b>{r.name}</b>
                  <span>
                    {plural(r.devicesCount, 'аппарат', 'аппарата', 'аппаратов')} · {plural(r.appointmentsCount, 'запись', 'записи', 'записей')}
                  </span>
                </div>
                {confirmId === r.id ? (
                  <button className="btn btn-danger room-confirm" onClick={() => void run(() => roomsApi.remove(r.id), () => setConfirmId(null))} disabled={busy}>
                    Точно удалить?
                  </button>
                ) : (
                  <>
                    <button
                      className="room-icon-btn"
                      onClick={() => {
                        setEditId(r.id);
                        setEditName(r.name);
                        setConfirmId(null);
                        setError(null);
                      }}
                      aria-label={`Переименовать «${r.name}»`}
                    >
                      <Pencil size={18} />
                    </button>
                    <button
                      className="room-icon-btn room-del"
                      onClick={() => {
                        setConfirmId(r.id);
                        setError(null);
                      }}
                      aria-label={`Удалить «${r.name}»`}
                    >
                      <Trash2 size={18} />
                    </button>
                  </>
                )}
              </>
            )}
          </li>
        ))}
      </ul>

      <form
        className="room-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          className="room-input"
          value={newName}
          maxLength={30}
          placeholder={`Например: Каб. ${(rooms?.length ?? 0) + 1}`}
          aria-label="Название нового кабинета"
          onChange={(e) => setNewName(e.target.value)}
        />
        <button className="btn btn-primary" type="submit" disabled={busy || !newName.trim()}>
          <Plus size={18} /> Добавить
        </button>
      </form>
    </section>
  );
}
