import { CirclePlay, Minus, OctagonX, Plus, RefreshCcw, Timer, TriangleAlert, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { devicesApi, type RemoteCommand } from './devicesApi';
import { playBeep, setSoundEnabled, soundEnabled } from './deviceSound';
import { showCurrent, timeLeds } from './remoteLogic';
import type { DeviceDto } from './types';
import { useHold } from './useHold';
import './Remote.css';

interface Props {
  device: DeviceDto;
  /** Сколько осталось (сек), если процедура идёт */
  remainingSec: number | null;
  /** Сколько секунд назад сервер прислал данные — чтобы плавный подъём тока на экране шёл без рывков */
  ageSec: number;
  onAction: (action: () => Promise<DeviceDto>) => void;
}

const RAMP_PER_SEC = 0.14; // доля диапазона в секунду (как на сервере)

/**
 * Пульт дистанционного управления: те же 6 кнопок, что и на самом приборе — «Старт», «Стоп», «Время», «Диапазон», «+», «−».
 * Приложение только пересылает нажатия — как прибор на них реагирует, определяет его «прошивка»
 * (в демо-версии это backend/src/devices/device-firmware.ts).
 */
export default function RemotePanel({ device, remainingSec, ageSec, onAction }: Props) {
  const { remote, session, assignment } = device;
  const connected = device.connectionStatus === 'CONNECTED';
  const status = session?.status ?? null;
  const procedure = status === 'RUNNING' || status === 'PAUSED'; // процедура идёт (или обрыв цепи)
  const expired = status === 'TIME_EXPIRED';
  const idle = connected && !session;
  const ready = idle && !!assignment;
  const broken = remote.circuitBroken;
  const [sound, setSound] = useState(soundEnabled);

  // Не отправляем новую команду, пока не ответили на предыдущую. Звук берём из ответа прибора.
  const inflight = useRef(false);
  const press = (command: RemoteCommand, fast = false, targetMa?: number) => {
    if (inflight.current) return;
    inflight.current = true;
    onAction(async () => {
      try {
        const result = await devicesApi.command(device.id, command, fast, targetMa);
        playBeep(result.remote.sound);
        return result;
      } finally {
        inflight.current = false;
      }
    });
  };

  // Звуки, которые прибор подаёт сам: серия сигналов, когда время вышло, и прерывистый сигнал при обрыве цепи
  const prevStatus = useRef(status);
  useEffect(() => {
    if (prevStatus.current === 'RUNNING' && status === 'TIME_EXPIRED') playBeep('finish');
    prevStatus.current = status;
  }, [status]);
  useEffect(() => {
    if (!broken) return;
    playBeep('alarm');
    const t = setInterval(() => playBeep('alarm'), 1000);
    return () => clearInterval(t);
  }, [broken]);

  // Ток на табло: если врач задал число, ток плавно растёт — считаем, докуда он дошёл за время с последнего ответа сервера
  const shownMa = (() => {
    if (!connected) return 0;
    if (remote.targetMa === null || status !== 'RUNNING') return remote.currentMa;
    const delta = remote.range * RAMP_PER_SEC * ageSec;
    return remote.targetMa >= remote.currentMa ? Math.min(remote.targetMa, remote.currentMa + delta) : Math.max(remote.targetMa, remote.currentMa - delta);
  })();
  const rising = status === 'RUNNING' && remote.targetMa !== null && Math.abs(shownMa - remote.targetMa) > 1e-6;

  const plus = useHold((fast) => press('PLUS', fast), connected && !expired && !broken && !(procedure && remote.atLimit));
  const minus = useHold((fast) => press('MINUS', fast), connected && status === 'RUNNING' && shownMa > 0);

  // Нужный ток: врач выбирает число, прибор сам плавно доводит до него ток
  const top = Math.min(remote.range, remote.maxMa);
  const initialWant = assignment ? Math.min(top, assignment.currentMa) : top;
  const [want, setWant] = useState(String(initialWant).replace('.', ','));
  const wantNum = Number(want.replace(',', '.'));
  const wantValid = Number.isFinite(wantNum) && wantNum > 0 && wantNum <= top + 1e-9;
  useEffect(() => {
    // другой диапазон — подставляем допустимое значение
    if (Number.isFinite(wantNum) && wantNum > top) setWant(String(top).replace('.', ','));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top]);

  const leds = timeLeds(remote.started, remote.interval, session && !remote.infinite ? remainingSec : null);
  const noTimes = ready && remote.started && remote.allowedIntervals.length === 0 && !remote.infiniteAllowed;
  const canStartCurrent = (idle && ready && remote.started && remote.interval !== null) || status === 'RUNNING';
  const target = assignment?.currentMa ?? null;

  // Одна короткая подсказка — только когда она действительно нужна
  let hint: string | null = null;
  if (!connected) hint = 'Подключите аппарат — кнопка «Подключить» ниже.';
  else if (expired) hint = 'Время вышло. Снимите аппарат и нажмите «Подтвердить завершение».';
  else if (ready && !remote.started) hint = 'Нажмите «Старт».';
  else if (ready && remote.interval === null) hint = 'Выберите время кнопкой «Время».';

  return (
    <div className={`rem${connected ? '' : ' is-off'}`}>
      {broken && (
        <div className="rem-break" role="alert">
          <TriangleAlert size={26} />
          <div>
            <b>Обрыв цепи</b>
            <span>Ток отключён, время остановлено. Проверьте, что электроды плотно прилегают к коже.</span>
          </div>
          <button className="rem-break-btn" onClick={() => press('PATIENT_CONNECT')}>
            Контакт восстановлен — продолжить
          </button>
        </div>
      )}

      <div className="rem-top">
        <div className="rem-display" aria-label="Ток">
          <span className="rem-label">Ток</span>
          <strong>{connected ? showCurrent(broken ? 0 : shownMa, remote.range) : '-.--'}</strong>
          <span className="rem-unit">мА</span>
          {rising && remote.targetMa !== null && <span className="rem-rise">растёт до {showCurrent(remote.targetMa, remote.range)}</span>}
        </div>

        <div className="rem-leds">
          <div className="rem-group">
            <span className="rem-label">Диапазон</span>
            <div className="rem-row">
              {[5, 50].map((r) => (
                <span key={r} className={`rem-pill${connected && remote.range === r ? ' is-on' : ''}`}>
                  {r} мА
                </span>
              ))}
            </div>
          </div>
          <div className="rem-group">
            <span className="rem-label">Время, мин</span>
            <div className="rem-row">
              {leds.map((l) => (
                <span key={l.min} className="rem-led-wrap">
                  <i className={`rem-led rem-led-${connected ? l.state : 'off'}`} />
                  <small>{l.min}</small>
                </span>
              ))}
            </div>
          </div>
        </div>
        <button
          className="rem-sound"
          onClick={() => {
            setSoundEnabled(!sound);
            setSound(!sound);
          }}
          aria-label={sound ? 'Выключить звук прибора' : 'Включить звук прибора'}
          title={sound ? 'Звук прибора включён' : 'Звук прибора выключен'}
        >
          {sound ? <Volume2 size={22} /> : <VolumeX size={22} />}
        </button>
      </div>

      {remote.infinite && <p className="rem-chosen">«По часам врача»: процедура засчитается, когда вы нажмёте «Стоп».</p>}

      <div className="rem-buttons">
        <button className="rem-btn rem-start" onClick={() => press('START')} disabled={!ready || remote.started}>
          <CirclePlay size={22} /> Старт
        </button>
        <button className="rem-btn" onClick={() => press('TIME')} disabled={!ready || !remote.started || noTimes}>
          <Timer size={22} /> Время
        </button>
        <button className="rem-btn" onClick={() => press('RANGE')} disabled={!connected || expired} title="Диапазон тока 5 мА ↔ 50 мА">
          <RefreshCcw size={22} /> Диапазон
        </button>

        <div className="rem-pm">
          <button className="rem-round" aria-label="Уменьшить ток" disabled={status !== 'RUNNING' || shownMa <= 0} {...minus}>
            <Minus size={30} />
          </button>
          <button
            className="rem-round"
            aria-label="Увеличить ток"
            disabled={!connected || expired || broken || (procedure && remote.atLimit) || !assignment}
            {...plus}
          >
            <Plus size={30} />
          </button>
        </div>

        <button className="rem-btn rem-stop" onClick={() => press('STOP')} disabled={!connected || expired || (!remote.started && !procedure)}>
          <OctagonX size={22} /> Стоп
        </button>
      </div>

      {connected && !expired && (
        <div className="rem-want">
          <label htmlFor={`want-${device.id}`}>Нужный ток, мА</label>
          <input
            id={`want-${device.id}`}
            inputMode="decimal"
            value={want}
            onChange={(e) => setWant(e.target.value)}
            aria-invalid={!wantValid}
          />
          <button className="rem-want-btn" onClick={() => press('SET_CURRENT', false, wantNum)} disabled={!wantValid || !canStartCurrent || broken}>
            {status === 'RUNNING' ? 'Установить' : 'Пустить ток'}
          </button>
          <span className="rem-want-note">
            {wantValid ? 'Ток поднимется плавно, сам.' : `Допустимо от ${showCurrent(remote.stepMa, remote.range)} до ${showCurrent(top, remote.range)} мА`}
          </span>
        </div>
      )}

      {status === 'RUNNING' && remote.atLimit && <p className="rem-note rem-note-warn">Достигнут предел тока ({showCurrent(remote.maxMa, remote.range)} мА).</p>}
      {noTimes && <p className="rem-note rem-note-warn">Для этой записи нет подходящего времени. Запишите пациента заново в «Расписании».</p>}
      {hint && <p className="rem-hint">{hint}</p>}
      {target !== null && (
        <p className="rem-target">
          По курсу назначено: <b>{showCurrent(target, remote.range)} мА</b>
          {status === 'RUNNING' && (
            <span className="rem-bar" aria-hidden="true">
              <i style={{ width: `${Math.min(100, (shownMa / target) * 100)}%` }} />
            </span>
          )}
        </p>
      )}

      {status === 'RUNNING' && (
        <button className="rem-demo" onClick={() => press('PATIENT_DISCONNECT')}>
          Демо: имитировать обрыв цепи
        </button>
      )}
    </div>
  );
}
