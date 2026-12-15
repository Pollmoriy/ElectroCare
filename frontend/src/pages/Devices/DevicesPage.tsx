import { Plus, Radar } from 'lucide-react';
import { useMemo, useState } from 'react';
import { simulatedDriver } from '../../services/deviceDriver';
import AssignModal from './AssignModal';
import DeviceDetail from './DeviceDetail';
import DeviceFormModal from './DeviceFormModal';
import DeviceList from './DeviceList';
import { devicesApi } from './devicesApi';
import ScanModal from './ScanModal';
import type { DeviceDto } from './types';
import { useDevices } from './useDevices';
import './DevicesPage.css';

type ModalState = null | 'add' | 'edit' | 'scan' | 'assign';

// Страница «Устройства». Данные — из БД через backend (/api/devices), см. devicesApi.ts.
export default function DevicesPage() {
  const { items, now, loading, error, apply, drop } = useDevices();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<ModalState>(null);
  const [connecting, setConnecting] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(({ device: d }) =>
      [d.name, d.code, d.room?.name, d.session?.patient.shortName, d.assignment?.patient.shortName]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q)),
    );
  }, [items, query]);

  // выбран первый аппарат, пока врач не выбрал сам
  const selected = items.find((i) => i.device.id === selectedId) ?? items[0] ?? null;

  /** Любое действие врача: выполнить на сервере → показать свежие данные или текст ошибки. */
  const perform = async (action: () => Promise<DeviceDto>) => {
    setBusy(true);
    setActionError(null);
    try {
      apply(await action());
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Не удалось выполнить действие');
    } finally {
      setBusy(false);
    }
  };

  // Подключение: сначала «аппарат» отвечает (симулятор), потом статус пишется в БД
  const connect = async (id: number) => {
    setConnecting((s) => new Set(s).add(id));
    setActionError(null);
    try {
      await simulatedDriver.connect(id);
      apply(await devicesApi.connect(id));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Не удалось подключить аппарат');
    } finally {
      setConnecting((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div>
      <div className="dev-head">
        <div>
          <h1 className="page-title">Устройства</h1>
          <p className="page-subtitle">Управление электрофорезами и их настройка</p>
        </div>
        <div className="dev-head-actions">
          <button className="btn" onClick={() => setModal('scan')}>
            <Radar size={16} /> Найти устройства
          </button>
          <button className="btn btn-primary" onClick={() => setModal('add')}>
            <Plus size={16} /> Добавить устройство
          </button>
        </div>
      </div>

      {(error || actionError) && (
        <div className="dev-banner" role="alert">
          {actionError ?? `Нет связи с сервером: ${error}`}
        </div>
      )}

      {loading ? (
        <div className="card dev-empty">Загрузка устройств…</div>
      ) : items.length === 0 ? (
        <div className="card dev-empty">
          Устройств пока нет. Нажмите «Найти устройства» или «Добавить устройство».
        </div>
      ) : (
        <div className="dev-layout">
          <DeviceList
            items={filtered}
            now={now}
            selectedId={selected?.device.id ?? null}
            connectingIds={connecting}
            query={query}
            onQuery={setQuery}
            onSelect={setSelectedId}
          />
          {selected && (
            <DeviceDetail
              key={`${selected.device.id}:${selected.device.assignment?.appointmentId ?? 0}`}
              item={selected}
              now={now}
              connecting={connecting.has(selected.device.id)}
              busy={busy}
              onConnect={() => void connect(selected.device.id)}
              onAction={(a) => void perform(a)}
              onEdit={() => setModal('edit')}
              onAssign={() => setModal('assign')}
            />
          )}
        </div>
      )}

      {modal === 'scan' && (
        <ScanModal
          knownCodes={items.map((i) => i.device.code)}
          onClose={() => setModal(null)}
          onAdded={(d) => {
            apply(d);
            setSelectedId(d.id);
          }}
        />
      )}
      {modal === 'add' && (
        <DeviceFormModal
          device={null}
          onClose={() => setModal(null)}
          onSaved={(d) => {
            apply(d);
            setSelectedId(d.id);
            setModal(null);
          }}
          onDeleted={() => undefined}
        />
      )}
      {modal === 'edit' && selected && (
        <DeviceFormModal
          device={selected.device}
          onClose={() => setModal(null)}
          onSaved={(d) => {
            apply(d);
            setModal(null);
          }}
          onDeleted={(id) => {
            drop(id);
            setSelectedId(null);
            setModal(null);
          }}
        />
      )}
      {modal === 'assign' && selected && (
        <AssignModal
          device={selected.device}
          onClose={() => setModal(null)}
          onAssigned={(d) => {
            apply(d);
            setModal(null);
          }}
        />
      )}
    </div>
  );
}
