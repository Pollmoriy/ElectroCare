import { HashRouter, Routes, Route } from 'react-router-dom';
import Layout from '../components/layout/Layout';
import DashboardPage from '../pages/Dashboard/DashboardPage';
import PatientsPage from '../pages/Patients/PatientsPage';
import SchedulePage from '../pages/Schedule/SchedulePage';
import DevicesPage from '../pages/Devices/DevicesPage';
import SettingsPage from '../pages/Settings/SettingsPage';

// Все маршруты уже подключены. Этот файл трогать не нужно —
// каждый работает только внутри своей папки в pages/.
// (HashRouter нужен, чтобы приложение работало внутри Electron.)
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/patients" element={<PatientsPage />} />
          <Route path="/schedule" element={<SchedulePage />} />
          <Route path="/devices" element={<DevicesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
