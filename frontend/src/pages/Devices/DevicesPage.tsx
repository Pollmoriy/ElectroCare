import './DevicesPage.css';

// Страница «Устройства». Здесь работает тот, кто взял эту страницу.
// Свои компоненты складывайте рядом, в папке pages/Devices/.
export default function DevicesPage() {
  return (
    <div>
      <h1 className="page-title">Устройства</h1>
      <p className="page-subtitle">Управление электрофорезами и их настройка</p>

      <div className="card">Здесь будет содержимое страницы «Устройства».</div>
    </div>
  );
}
