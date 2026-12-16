// Формат данных, который backend отдаёт панели уведомлений (значок колокольчика в верхней панели).
// Frontend использует такой же набор типов (frontend/src/components/notifications/types.ts).

export type NotificationKind = 'TIMER_FINISHED' | 'MISSED';

export interface NotificationItemDto {
  id: number;
  kind: NotificationKind;
  message: string; // «Иванов И. И. · Каб. 1 · ЭФ-001»
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsDto {
  enabled: boolean; // общий переключатель: включено хотя бы одно из уведомлений
  notifyTimerFinished: boolean;
  notifyMissed: boolean;
  soundEnabled: boolean;
  unreadCount: number;
  items: NotificationItemDto[];
}
