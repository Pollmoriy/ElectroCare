import './SchedulePage.css';

// Страница «Расписание». Здесь работает тот, кто взял эту страницу.
// Свои компоненты складывайте рядом, в папке pages/Schedule/.
export default function SchedulePage() {
  return (
    <div>
      <h1 className="page-title">Расписание</h1>
      <p className="page-subtitle">Все назначенные процедуры</p>

      <div className="card">Здесь будет содержимое страницы «Расписание».</div>
    </div>
  );
}
