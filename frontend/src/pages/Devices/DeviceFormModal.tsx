import { useEffect, useState } from 'react';
import { devicesApi } from './devicesApi';
import Modal from './Modal';
import type { DeviceDto, RoomDto } from './types';

interface Props {
  device: DeviceDto | null; // null — добавление нового
  onClose: () => void;
  onSaved: (device: DeviceDto) => void;
  onDeleted: (id: number) => void;
}

export default function DeviceFormModal({ device, onClose, onSaved, onDeleted }: Props) {
  const [name, setName] = useState(device?.name ?? '');
  const [code, setCode] = useState(device?.code ?? '');
  const [roomId, setRoomId] = useState<string>(device?.room ? String(device.room.id) : '');
  const [rooms, setRooms] = useState<RoomDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    devicesApi.rooms().then(setRooms).catch(() => setRooms([]));
  }, []);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const body = { name, code, roomId: roomId ? Number(roomId) : null };
      onSaved(device ? await devicesApi.update(device.id, body) : await devicesApi.create(body));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!device) return;
    setSaving(true);
    setError(null);
    try {
      await devicesApi.remove(device.id);
      onDeleted(device.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось удалить');
      setConfirmDelete(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={device ? 'Настройки устройства' : 'Добавить устройство'} onClose={onClose}>
      <div className="dev-form">
        <label>
          Название
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Электрофорез №1" autoFocus />
        </label>
        <label>
          Идентификатор
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ЭФ-001" />
        </label>
        <label>
          Кабинет
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">Не выбран</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        {error && <div className="dev-form-error">{error}</div>}
      </div>

      <div className="dev-modal-actions">
        {device &&
          (confirmDelete ? (
            <button className="btn btn-danger dev-actions-left" onClick={remove} disabled={saving}>
              Точно удалить?
            </button>
          ) : (
            <button className="btn dev-actions-left" onClick={() => setConfirmDelete(true)} disabled={saving}>
              Удалить
            </button>
          ))}
        <button className="btn" onClick={onClose}>
          Отмена
        </button>
        <button className="btn btn-primary" onClick={submit} disabled={saving || !name.trim() || !code.trim()}>
          Сохранить
        </button>
      </div>
    </Modal>
  );
}
