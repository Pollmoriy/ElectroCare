// Сигналы о новом уведомлении: звук и системное окно Windows (если приложение не в фокусе).

export type AlertSound = 'TIMER_FINISHED' | 'MISSED' | 'TEST';

let audio: AudioContext | null = null;

// ---------- громкость ----------
// Хранится на этом компьютере (в самом приложении), а не в БД: громкость зависит от колонок на рабочем месте врача.
const VOLUME_KEY = 'electrocare.soundVolume';
export const DEFAULT_VOLUME = 80; // в процентах

export function getVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function setVolume(percent: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(Math.min(100, Math.max(0, Math.round(percent)))));
  } catch {
    // хранилище недоступно — громкость просто останется прежней
  }
}

/** Ползунок линейный, а слух — нет: возводим в квадрат, чтобы тихие значения различались так же заметно, как громкие. */
const gainFor = (percent: number) => (percent / 100) ** 2;

function context(): AudioContext {
  audio ??= new AudioContext();
  return audio;
}

// В Electron звук разрешён и без клика, но на всякий случай «будим» аудио при первом действии врача —
// тогда сигнал не потеряется, даже если браузерный движок решит его заблокировать.
if (typeof window !== 'undefined') {
  const unlock = () => void context().resume().catch(() => undefined);
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

interface Tone {
  at: number; // через сколько секунд от старта
  freq: number;
  len: number;
}

// Истёкший таймер — самый важный сигнал: три двойных «пик-пик» (пациент подключён к аппарату).
// Пропущенная запись — мягкий нисходящий сигнал, он не требует срочных действий.
const PATTERNS: Record<AlertSound, { tones: Tone[]; volume: number; wave: OscillatorType }> = {
  TIMER_FINISHED: {
    volume: 1,
    wave: 'triangle',
    tones: [0, 0.75, 1.5].flatMap((t) => [
      { at: t, freq: 988, len: 0.2 },
      { at: t + 0.26, freq: 1319, len: 0.3 },
    ]),
  },
  // короткий пример для проверки громкости ползунком
  TEST: {
    volume: 1,
    wave: 'triangle',
    tones: [
      { at: 0, freq: 988, len: 0.2 },
      { at: 0.26, freq: 1319, len: 0.3 },
    ],
  },
  MISSED: {
    volume: 0.7,
    wave: 'sine',
    tones: [
      { at: 0, freq: 740, len: 0.28 },
      { at: 0.34, freq: 587, len: 0.4 },
    ],
  },
};

/** Проиграть сигнал. Возвращает false, если звук не удалось воспроизвести. */
export async function playAlert(kind: AlertSound): Promise<boolean> {
  try {
    const ctx = context();
    await ctx.resume();
    const { tones, volume: relative, wave } = PATTERNS[kind];
    const percent = getVolume();
    if (percent === 0) return true; // «Без звука»
    const volume = relative * gainFor(percent);
    const start = ctx.currentTime + 0.05;
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.value = t.freq;
      gain.gain.setValueAtTime(0.0001, start + t.at);
      gain.gain.exponentialRampToValueAtTime(volume, start + t.at + 0.02);
      gain.gain.setValueAtTime(volume, start + t.at + t.len - 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + t.at + t.len);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start + t.at);
      osc.stop(start + t.at + t.len + 0.02);
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

/** Системное уведомление — полезно, если врач свернул окно ElectroCare. Звук у него выключен: звуком управляет наша настройка. */
export function showSystemNotification(title: string, body: string) {
  try {
    if (document.hasFocus() || typeof Notification === 'undefined') return;
    const show = () => new Notification(title, { body, silent: true });
    if (Notification.permission === 'granted') show();
    else if (Notification.permission === 'default') {
      void Notification.requestPermission().then((p) => {
        if (p === 'granted') show();
      });
    }
  } catch {
    // не критично
  }
}
