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

export const KIND_ROUTE: Record<NotificationKind, string> = {
  TIMER_FINISHED: '/',
  MISSED: '/schedule',
};
