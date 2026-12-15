import { Check, Plus, Radar } from 'lucide-react';
import { useEffect, useState } from 'react';
import { simulatedDriver } from '../../services/deviceDriver';
import { devicesApi } from './devicesApi';
import Modal from './Modal';
import type { DeviceDto } from './types';

interface Props {
  knownCodes: string[];
  onClose: () => void;
  onAdded: (device: DeviceDto) => void;
}

/** Имитация поиска аппаратов (слой deviceDriver). Найденный новый аппарат добавляется в БД. */
export default function ScanModal({ knownCodes, onClose, onAdded }: Props) {
  const [found, setFound] = useState<string[] | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    simulatedDriver.scan().then(setFound).catch(() => setError('Не удалось выполнить поиск'));
  }, []);

  const add = async (code: string) => {
    try {
      const number = code.match(/\d+/)?.[0];
      const device = await devicesApi.create({
        name: number ? `Электрофорез №${Number(number)}` : `Электрофорез ${code}`,
        code,
        roomId: null,
      });
      setAdded((a) => [...a, code]);
      onAdded(device);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось добавить');
    }
  };

  return (
    <Modal title="Поиск устройств" onClose={onClose}>
      {found === null && !error && (
        <div className="dev-scan">
          <Radar size={28} className="dev-spin" />
          <span>Ищем аппараты поблизости…</span>
        </div>
      )}
      {error && <div className="dev-form-error">{error}</div>}
      {found && (
        <ul className="dev-pick-list">
          {found.map((code) => {
            const known = knownCodes.includes(code) || added.includes(code);
            return (
              <li key={code} className="dev-scan-row">
                <strong>{code}</strong>
                {known ? (
                  <span className="badge badge-green">
                    <Check size={12} /> Добавлено
                  </span>
                ) : (
                  <button className="btn btn-primary" onClick={() => add(code)}>
                    <Plus size={16} /> Добавить
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="dev-hint">Демонстрационный режим: аппараты не настоящие, обнаружение имитируется.</p>
    </Modal>
  );
}
