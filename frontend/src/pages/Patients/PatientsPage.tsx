import './PatientsPage.css';

// Страница «Пациенты». Здесь работает тот, кто взял эту страницу.
// Свои компоненты складывайте рядом, в папке pages/Patients/.
export default function PatientsPage() {
  return (
    <div>
      <h1 className="page-title">Пациенты</h1>
      <p className="page-subtitle">Общая база пациентов и их курсов лечения</p>

      <div className="card">Здесь будет содержимое страницы «Пациенты».</div>
    </div>
  );
}
