import NotificationsBell from '../notifications/NotificationsBell';
import TopbarSearch from './TopbarSearch';
import './Layout.css';
import TourLauncher from './tour/TourLauncher';

// Верхняя панель: поиск пациентов и уведомления.
export default function Topbar() {
  return (
    <header className="topbar">
      <TopbarSearch />
      <div className="topbar-right">
        <TourLauncher />
        <NotificationsBell />
      </div>
    </header>
  );
}
