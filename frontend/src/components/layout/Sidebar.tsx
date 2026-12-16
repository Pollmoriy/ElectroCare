import { NavLink } from 'react-router-dom';
import { Home, Users, CalendarDays, MonitorSmartphone, Settings, LogOut } from 'lucide-react';
import logo from '../../assets/logo.png';
import './Layout.css';
//meow
const MENU = [
  { to: '/', label: 'Главная', icon: Home },
  { to: '/patients', label: 'Пациенты', icon: Users },
  { to: '/schedule', label: 'Расписание', icon: CalendarDays },
  { to: '/devices', label: 'Устройства', icon: MonitorSmartphone },
  { to: '/settings', label: 'Настройки', icon: Settings },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <img
          src={logo}
          alt="ElectroCare"
          width={22}
          height={22}
          style={{ objectFit: 'contain', flexShrink: 0 }}
        />
        <span>ElectroCare</span>
      </div>

      <nav className="sidebar-menu">
        {MENU.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      <button className="sidebar-link sidebar-logout">
        <LogOut size={18} />
        Выйти
      </button>
    </aside>
  );
}