import { Bell, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { getVolume, playAlert, setVolume } from '../../components/notifications/alerts';
import './NotificationsCard.css';
import Toggle from './Toggle';
import type { UserSettings } from './types';

interface Props {
  value: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
  /** Подробная версия — для вкладки «Уведомления» (с пояснениями) */
  detailed?: boolean;
}

export default function NotificationsCard({ value, onChange, detailed }: Props) {
  const [soundFailed, setSoundFailed] = useState(false);
  const [volume, setVolumeState] = useState(getVolume);

  // Проверка звука: проигрываем сигнал сразу, чтобы врач убедился, что колонки работают и громкость подходит
  const testSound = async () => setSoundFailed(!(await playAlert('TIMER_FINISHED')));

  return (
    <section className="card set-card">
      <header className="set-card-head">
        <span className="set-icon">
          <Bell size={22} />
        </span>
        <div>
          <h2>Уведомления</h2>
          <p>Настройки уведомлений о процедурах</p>
        </div>
      </header>
      <div className="set-rows">
        <Toggle
          label="Уведомлять о завершении таймера"
          hint={detailed ? 'Придёт сообщение, когда время процедуры истекло и нужно снять аппарат' : undefined}
          checked={value.notifyTimerFinished}
          onChange={(v) => onChange({ notifyTimerFinished: v })}
        />
        <Toggle
          label="Уведомлять о пропущенных процедурах"
          hint={detailed ? 'Если пациент не пришёл, запись попадёт в уведомления' : undefined}
          checked={value.notifyMissed}
          onChange={(v) => onChange({ notifyMissed: v })}
        />
        <Toggle
          label="Звуковые уведомления"
          hint={detailed ? 'Звуковой сигнал при окончании процедуры и пропущенной записи' : undefined}
          checked={value.soundEnabled}
          onChange={(v) => {
            onChange({ soundEnabled: v });
            if (v) void testSound(); // включили — сразу слышно, как это звучит
          }}
        />
        {value.soundEnabled && (
          <div className="set-sound-test">
            <label className="set-volume">
              <span>
                Громкость: <b>{volume === 0 ? 'без звука' : `${volume}%`}</b>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={volume}
                aria-label="Громкость звукового сигнала"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolumeState(v);
                  setVolume(v);
                }}
                // отпустили ползунок — короткий пример, чтобы услышать новую громкость
                onPointerUp={() => void playAlert('TEST')}
                onKeyUp={(e) => e.key.startsWith('Arrow') && void playAlert('TEST')}
              />
            </label>
            <button className="btn" onClick={() => void testSound()}>
              <Volume2 size={18} /> Проверить звук
            </button>
            {soundFailed && <span className="set-error-soft">Звук не воспроизвёлся. Проверьте громкость и устройство вывода Windows.</span>}
          </div>
        )}
      </div>
    </section>
  );
}
