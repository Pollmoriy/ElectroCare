import NotificationsBell from '../notifications/NotificationsBell';
import TopbarSearch from './TopbarSearch';
import './Layout.css';

// Верхняя панель: поиск пациентов и уведомления.
export default function Topbar() {
  return (
    <header className="topbar">
      <TopbarSearch />
      <div className="topbar-right">
        <NotificationsBell />
      </div>
    </header>
  );
}
