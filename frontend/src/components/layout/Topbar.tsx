import { Search, Bell } from 'lucide-react';
import './Layout.css';

export default function Topbar() {
  return (
    <header className="topbar">
      <div className="topbar-search">
        <Search size={16} />
        <input placeholder="Поиск по пациентам…" />
      </div>
      <div className="topbar-right">
        <Bell size={20} />
        <div className="topbar-user">
          <div className="topbar-avatar" />
          <div>
            <div className="topbar-name">Иванова А. В.</div>
            <div className="topbar-role">Врач</div>
          </div>
        </div>
      </div>
    </header>
  );
}
