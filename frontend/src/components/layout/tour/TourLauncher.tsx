import { BookOpen } from 'lucide-react';
import { useState } from 'react';
import Tour from './Tour';
import './Tour.css';

const SEEN_KEY = 'electrocare.tour.seen';

const wasSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
};

/**
 * Кнопка «Обучение» (книжка с вопросом) для верхней панели.
 * Пока обучение не запускали ни разу, кнопка мягко пульсирует — чтобы новый сотрудник её заметил.
 */
export default function TourLauncher() {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(wasSeen);

  const finish = () => {
    setOpen(false);
    setSeen(true);
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // память браузера недоступна — не страшно
    }
  };

  return (
    <>
      <button className={`tour-btn${seen ? '' : ' is-new'}`} onClick={() => setOpen(true)} title="Обучение работе с программой" aria-label="Обучение работе с программой">
        <span className="tour-btn-icon">
          <BookOpen size={22} />
          <i className="tour-q">?</i>
        </span>
        <span>Обучение</span>
      </button>
      {open && <Tour onClose={finish} />}
    </>
  );
}
