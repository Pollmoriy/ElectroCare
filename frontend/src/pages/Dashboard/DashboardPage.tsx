import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ActiveProcedures from './ActiveProcedures';
import AttentionBanner from './AttentionBanner';
import DatePicker from './DatePicker';
import DeviceMiniList from './DeviceMiniList';
import DevicePanel from './DevicePanel';
import Modal from './Modal';
import StatCards from './StatCards';
import TodaySchedule from './TodaySchedule';
import { dashboardApi } from './dashboardApi';
import { addDays, isSameDay, startOfDay, urgency } from './format';
import { remainingNow, useDashboard } from './useDashboard';
import type { DeviceDto, DeviceItem } from './types';
import './DashboardPage.css';

// Главная — рабочий экран врача. Данные живые: из БД через backend (устройства — каждые 5 с, расписание — 15 с).
export default function DashboardPage() {
  const navigate = useNavigate();
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const { items, appointments, patientCount, loading, error, now, apply, reloadDevices, reloadSchedule } = useDashboard(day);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stopTarget, setStopTarget] = useState<DeviceItem | null>(null);

  const isToday = isSameDay(day, new Date());

  // Активные: сверху те, у кого истекло время, потом идущие (у кого меньше осталось — выше), потом остальные
  const active = useMemo(
    () =>
      items
        .filter((i) => urgency(i.device) !== null)
        .sort(
          (a, b) =>
            urgency(a.device)! - urgency(b.device)! ||
            remainingNow(a, now) - remainingNow(b, now) ||
            a.device.code.localeCompare(b.device.code),
        ),
    [items, now],
  );
  const expired = active.filter((i) => i.device.session?.status === 'TIME_EXPIRED');

  // Выбранный аппарат: тот, что нажал врач; иначе самый срочный
  const selected = items.find((i) => i.device.id === selectedId) ?? active[0] ?? items[0] ?? null;

  const stats = useMemo(() => {
    const list = appointments.filter((a) => a.status !== 'CANCELED');
    return {
      patients: patientCount,
      total: list.length,
      running: list.filter((a) => a.status === 'IN_PROGRESS').length,
      waiting: list.filter((a) => a.status === 'SCHEDULED').length,
      missed: list.filter((a) => a.status === 'MISSED').length,
      done: list.filter((a) => a.status === 'COMPLETED').length,
    };
  }, [appointments, patientCount]);

  function showNotice(text: string) {
    setNotice(text);
    setTimeout(() => setNotice(null), 4000);
  }

  /** Любое действие врача: выполнить на сервере → показать свежие данные или текст ошибки. */
  async function perform(action: () => Promise<DeviceDto>, okText?: string, afterOk?: () => void) {
    setBusy(true);
    setActionError(null);
    try {
      apply(await action());
      void reloadSchedule();
      if (okText) showNotice(okText);
      afterOk?.();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Не удалось выполнить действие');
      void reloadDevices(); // состояние могло измениться — берём актуальное
    } finally {
      setBusy(false);
    }
  }

  const pause = (i: DeviceItem) => perform(() => dashboardApi.pause(i.device.id));
  const resume = (i: DeviceItem) => perform(() => dashboardApi.resume(i.device.id));
  const confirm = (i: DeviceItem) =>
    perform(
      () => dashboardApi.confirm(i.device.id),
      `Процедура завершена: ${i.device.session?.patient.shortName ?? ''}`,
      () => setSelectedId(null), // дальше показываем следующий по срочности аппарат
    );

  const go = (path: string) => navigate(path);

  return (
    <div className="dash-page">
      <div className="dash-head">
        <div>
          <h1 className="page-title">Главная</h1>
          <p className="page-subtitle">Обзор всех процедур и устройств</p>
        </div>
        <div className="dash-date">
          <button className="dash-icon-btn" aria-label="Предыдущий день" onClick={() => setDay(addDays(day, -1))}>
            <ChevronLeft size={22} />
          </button>
          <DatePicker value={day} onChange={setDay} />
          <button className="dash-icon-btn" aria-label="Следующий день" onClick={() => setDay(addDays(day, 1))}>
            <ChevronRight size={22} />
          </button>
          {!isToday && (
            <button className="btn" onClick={() => setDay(startOfDay(new Date()))}>
              Сегодня
            </button>
          )}
        </div>
      </div>

      {(error || actionError) && (
        <div className="dash-banner is-error" role="alert">
          {actionError ?? error}
        </div>
      )}
      {notice && <div className="dash-banner is-ok">{notice}</div>}

      <AttentionBanner expired={expired} busy={busy} onConfirm={confirm} onSelect={(i) => setSelectedId(i.device.id)} />

      <StatCards stats={stats} isToday={isToday} onGo={go} />

      {loading ? (
        <div className="card dash-empty">Загрузка…</div>
      ) : (
        <div className="dash-grid">
          <div className="dash-col">
            <ActiveProcedures
              items={active}
              now={now}
              selectedId={selected?.device.id ?? null}
              busy={busy}
              onSelect={setSelectedId}
              onPause={pause}
              onResume={resume}
              onConfirm={confirm}
              onOpenDevices={() => go('/devices')}
            />
            <TodaySchedule appointments={appointments} day={day} isToday={isToday} now={now} onOpenSchedule={() => go('/schedule')} />
          </div>
          <div className="dash-col">
            {selected && (
              <DevicePanel
                key={selected.device.id}
                item={selected}
                now={now}
                busy={busy}
                onPause={() => void pause(selected)}
                onResume={() => void resume(selected)}
                onStop={() => setStopTarget(selected)}
                onConfirm={() => void confirm(selected)}
                onOpenDevices={() => go('/devices')}
              />
            )}
            <DeviceMiniList items={items} now={now} selectedId={selected?.device.id ?? null} onSelect={setSelectedId} onAdd={() => go('/devices')} />
          </div>
        </div>
      )}

      {stopTarget && (
        <Modal
          title="Остановить процедуру?"
          onClose={() => setStopTarget(null)}
          footer={
            <>
              <button className="btn" onClick={() => setStopTarget(null)}>
                Продолжить процедуру
              </button>
              <button
                className="btn btn-danger"
                disabled={busy}
                onClick={() => {
                  const target = stopTarget;
                  setStopTarget(null);
                  void perform(() => dashboardApi.stop(target.device.id), 'Процедура остановлена');
                }}
              >
                Остановить
              </button>
            </>
          }
        >
          <p className="dash-confirm-text">
            <b>{stopTarget.device.session?.patient.shortName}</b> ({stopTarget.device.code}). Процедура прекратится досрочно и{' '}
            <b>не будет засчитана</b> в курс. Запись вернётся в расписание.
          </p>
        </Modal>
      )}
    </div>
  );
}
