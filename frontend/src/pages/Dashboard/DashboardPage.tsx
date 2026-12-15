import './DashboardPage.css';

// Страница «Главная». Здесь работает тот, кто взял эту страницу.
// Свои компоненты складывайте рядом, в папке pages/Dashboard/.
export default function DashboardPage() {
  return (
    <div>
      <h1 className="page-title">Главная</h1>
      <p className="page-subtitle">Обзор всех процедур и устройств</p>

      <div className="card">Здесь будет содержимое страницы «Главная».</div>
    </div>
  );
}
