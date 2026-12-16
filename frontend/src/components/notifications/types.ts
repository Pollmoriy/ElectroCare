// Типы уведомлений — повторяют ответы backend (backend/src/notifications/notifications.types.ts).

export type NotificationKind = 'TIMER_FINISHED' | 'MISSED';

export interface NotificationItem {
  id: number;
  kind: NotificationKind;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsData {
  enabled: boolean;
  notifyTimerFinished: boolean;
  notifyMissed: boolean;
  soundEnabled: boolean;
  unreadCount: number;
  items: NotificationItem[];
}

export const KIND_TITLE: Record<NotificationKind, string> = {
  TIMER_FINISHED: 'Время процедуры истекло',
  MISSED: 'Пропущена процедура',
};

/** Куда ведёт клик по уведомлению: истёкший таймер подтверждают на «Главной», пропуск смотрят в расписании. */
export const KIND_ROUTE: Record<NotificationKind, string> = {
  TIMER_FINISHED: '/',
  MISSED: '/schedule',
};
