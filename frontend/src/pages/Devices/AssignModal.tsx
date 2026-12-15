import { useEffect, useState } from 'react';
import { devicesApi } from './devicesApi';
import Modal from './Modal';
import { formatTime } from './statusMeta';
import type { AvailableAppointmentDto, DeviceDto } from './types';

interface Props {
  device: DeviceDto;
  onClose: () => void;
  onAssigned: (device: DeviceDto) => void;
}

/** Выбор записи из расписания, к которой ещё не привязан аппарат. */
export default function AssignModal({ device, onClose, onAssigned }: Props) {
  const [list, setList] = useState<AvailableAppointmentDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    devicesApi.availableAppointments().then(setList).catch((e: Error) => setError(e.message));
  }, []);

  const pick = async (appointmentId: number) => {
    try {
      onAssigned(await devicesApi.assign(device.id, appointmentId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось привязать');
    }
  };

  return (
    <Modal title={`Привязать пациента к «${device.name}»`} onClose={onClose}>
      {error && <div className="dev-form-error">{error}</div>}
      {list === null && !error && <div className="dev-empty">Загрузка…</div>}
      {list?.length === 0 && (
        <div className="dev-empty">Нет записей без аппарата. Запишите пациента в разделе «Расписание».</div>
      )}
      <ul className="dev-pick-list">
        {list?.map((a) => (
          <li key={a.appointmentId}>
            <button className="dev-pick" onClick={() => pick(a.appointmentId)}>
              <strong>{a.patient.shortName}</strong>
              <span>
                {formatTime(a.startsAt)} · {a.room} · процедура {a.procedureNumber} из {a.totalProcedures}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
