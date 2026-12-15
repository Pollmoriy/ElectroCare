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
    // Поиск в демо-режиме очень быстрый — растягиваем минимум до 2,4 с, чтобы анимация успела отыграть
    const pause = new Promise((r) => setTimeout(r, 2400));
    Promise.all([simulatedDriver.scan(), pause])
      .then(([codes]) => setFound(codes))
      .catch(() => setError('Не удалось выполнить поиск'));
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
          <div className="dev-radar" aria-hidden="true">
            <span className="dev-radar-grid g1" />
            <span className="dev-radar-grid g2" />
            <span className="dev-radar-sweep" />
            <span className="dev-radar-wave w1" />
            <span className="dev-radar-wave w2" />
            <span className="dev-radar-wave w3" />
            <span className="dev-radar-blip b1" />
            <span className="dev-radar-blip b2" />
            <span className="dev-radar-blip b3" />
            <span className="dev-radar-core">
              <Radar size={22} />
            </span>
          </div>
          <span className="dev-scan-text" role="status">Ищем аппараты поблизости</span>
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