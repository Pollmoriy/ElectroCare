import { Bell } from 'lucide-react';
import Toggle from './Toggle';
import type { UserSettings } from './types';

interface Props {
  value: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
  /** Подробная версия — для вкладки «Уведомления» (с пояснениями) */
  detailed?: boolean;
}

export default function NotificationsCard({ value, onChange, detailed }: Props) {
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
          hint={detailed ? 'Короткий звук вместе с уведомлением' : undefined}
          checked={value.soundEnabled}
          onChange={(v) => onChange({ soundEnabled: v })}
        />
      </div>
    </section>
  );
}
