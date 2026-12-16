import { Bell, BellOff, CalendarX, Timer, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KIND_ROUTE, KIND_TITLE, type NotificationItem } from './types';
import { useNotifications } from './useNotifications';
import './Notifications.css';

function ago(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  const d = new Date(iso);
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `сегодня, ${time}` : `${d.toLocaleDateString('ru-RU')}, ${time}`;
}

const KindIcon = ({ kind }: { kind: NotificationItem['kind'] }) =>
  kind === 'TIMER_FINISHED' ? <Timer size={18} /> : <CalendarX size={18} />;

export default function NotificationsBell() {
  const { data, offline, toasts, dismissToast, setEnabled, markRead, markAllRead, clear } = useNotifications();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // закрытие по клику снаружи и по Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const enabled = data?.enabled ?? true;
  const unread = enabled ? (data?.unreadCount ?? 0) : 0;

  const go = (n: NotificationItem) => {
    void markRead(n.id);
    setOpen(false);
    navigate(KIND_ROUTE[n.kind]);
  };

  return (
    <div className="ntf" ref={rootRef}>
      <button
        className={`ntf-bell${open ? ' is-open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={unread > 0 ? `Уведомления, непрочитанных: ${unread}` : 'Уведомления'}
        aria-expanded={open}
      >
        {enabled ? <Bell size={20} /> : <BellOff size={20} />}
        {unread > 0 && <span className="ntf-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="ntf-panel card" role="dialog" aria-label="Уведомления">
          <div className="ntf-head">
            <h3>Уведомления</h3>
            <label className="ntf-switch" title={enabled ? 'Отключить уведомления' : 'Включить уведомления'}>
              <span>{enabled ? 'Включены' : 'Отключены'}</span>
              <input type="checkbox" checked={enabled} onChange={(e) => void setEnabled(e.target.checked)} disabled={!data} />
              <i aria-hidden="true" />
            </label>
          </div>

          {offline && <div className="ntf-note ntf-note-error">Нет связи с сервером</div>}
          {!enabled && !offline && (
            <div className="ntf-note">
              Новые уведомления не создаются. Включите их, чтобы узнавать об окончании процедур и пропущенных записях.
            </div>
          )}

          {data && data.items.length === 0 && <div className="ntf-empty">Пока нет уведомлений</div>}

          <ul className="ntf-list">
            {data?.items.map((n) => (
              <li key={n.id}>
                <button className={`ntf-item ntf-${n.kind}${n.isRead ? '' : ' is-unread'}`} onClick={() => go(n)}>
                  <span className="ntf-icon">
                    <KindIcon kind={n.kind} />
                  </span>
                  <span className="ntf-text">
                    <strong>{KIND_TITLE[n.kind]}</strong>
                    <span>{n.message}</span>
                    <em>{ago(n.createdAt)}</em>
                  </span>
                  {!n.isRead && <span className="ntf-dot" aria-label="Не прочитано" />}
                </button>
              </li>
            ))}
          </ul>

          {data && data.items.length > 0 && (
            <div className="ntf-foot">
              <button className="ntf-link" onClick={() => void markAllRead()} disabled={data.unreadCount === 0}>
                Прочитать все
              </button>
              <button className="ntf-link" onClick={() => void clear()}>
                Очистить
              </button>
            </div>
          )}
        </div>
      )}

      {/* всплывающие подсказки о новых событиях — врач заметит их, даже если панель закрыта */}
      <div className="ntf-toasts" aria-live="polite">
        {!open && toasts.map((n) => (
          <div key={n.id} className={`ntf-toast ntf-${n.kind}`} role="alert">
            <button className="ntf-toast-main" onClick={() => go(n)}>
              <span className="ntf-icon">
                <KindIcon kind={n.kind} />
              </span>
              <span className="ntf-text">
                <strong>{KIND_TITLE[n.kind]}</strong>
                <span>{n.message}</span>
              </span>
            </button>
            <button className="ntf-toast-close" onClick={() => dismissToast(n.id)} aria-label="Закрыть">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
