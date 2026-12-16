// Сигналы о новом уведомлении: звук и системное окно Windows (если приложение не в фокусе).

let audio: AudioContext | null = null;

/** Короткий двойной сигнал. Включается настройкой «Звуковые уведомления». */
export function playBeep() {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    void ctx.resume();
    [0, 0.22].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = i === 0 ? 880 : 1175;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.22);
    });
  } catch {
    // звук не критичен
  }
}

/** Системное уведомление — полезно, если врач свернул окно ElectroCare. */
export function showSystemNotification(title: string, body: string) {
  try {
    if (document.hasFocus() || typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') new Notification(title, { body });
    else if (Notification.permission === 'default') {
      void Notification.requestPermission().then((p) => {
        if (p === 'granted') new Notification(title, { body });
      });
    }
  } catch {
    // не критично
  }
}
