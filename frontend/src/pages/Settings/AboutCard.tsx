import { Info } from 'lucide-react';

export default function AboutCard({ version }: { version: string }) {
  return (
    <section className="card set-card">
      <header className="set-card-head">
        <span className="set-icon">
          <Info size={22} />
        </span>
        <div>
          <h2>О программе</h2>
        </div>
      </header>
      <p className="set-line">
        <b>ElectroCare v{version}</b>
      </p>
      <p className="set-hint">Разработано для заботы о пациентах ♡</p>
      <p className="set-hint">Демонстрационная версия: аппараты имитируются, физическое оборудование не подключается.</p>
    </section>
  );
}
