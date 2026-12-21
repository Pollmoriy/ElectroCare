// Звуки прибора (имитация). Настоящий прибор пищит сам; в демо-версии эти сигналы проигрывает компьютер.
// Параметры — из ТЗ прибора: короткий сигнал 4 кГц; длинный — «пациент не подключён»;
// завершение процедуры — 3 пачки по 5 импульсов (20 мс, пауза 20 мс, между пачками 1 с);
// обрыв цепи — прерывистый сигнал 200 мс раз в секунду.

export type Beep = 'short' | 'long' | 'finish' | 'alarm';

const KEY = 'electrocare.device.sound';

export const soundEnabled = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};

export const setSoundEnabled = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // память недоступна — не страшно
  }
};

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    ctx ??= new Ctx();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Один импульс заданной длительности (сек) через offset секунд. */
function pulse(c: AudioContext, offset: number, duration: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  const t = c.currentTime + offset;
  osc.type = 'square';
  osc.frequency.value = 4000;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.003);
  gain.gain.setValueAtTime(0.12, t + Math.max(0.004, duration - 0.004));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + duration + 0.01);
}

export function playBeep(kind: Beep | null) {
  if (!kind || !soundEnabled()) return;
  const c = context();
  if (!c) return;
  if (kind === 'short') pulse(c, 0, 0.03); // по ТЗ 20 мс; чуть длиннее, чтобы было слышно через динамики
  else if (kind === 'long') pulse(c, 0, 0.7);
  else if (kind === 'alarm') pulse(c, 0, 0.2);
  else {
    for (let burst = 0; burst < 3; burst++) {
      for (let i = 0; i < 5; i++) pulse(c, burst * 1.0 + i * 0.06, 0.03);
    }
  }
}
