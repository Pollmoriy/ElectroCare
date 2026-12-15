import './SettingsPage.css';

// Страница «Настройки». Здесь работает тот, кто взял эту страницу.
// Свои компоненты складывайте рядом, в папке pages/Settings/.
export default function SettingsPage() {
  return (
    <div>
      <h1 className="page-title">Настройки</h1>
      <p className="page-subtitle">Параметры приложения и устройств</p>

      <div className="card">Здесь будет содержимое страницы «Настройки».</div>
    </div>
  );
}
