import { useState } from 'react';
import Modal from './Modal';
import CourseFields, { DEFAULT_COURSE, courseFieldsFilled, valuesToBody } from './CourseFields';
import type { CourseValues } from './CourseFields';
import { patientsApi } from './patientsApi';
import type { PatientCard } from './types';

interface Props {
  /** Если передан пациент — окно работает как «Редактирование», иначе как «Добавление». */
  patient?: PatientCard;
  onClose: () => void;
  /** Пациент сохранён; передаём свежую карточку. */
  onSaved: (card: PatientCard) => void;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function PatientFormModal({ patient, onClose, onSaved }: Props) {
  const editing = !!patient;
  const [lastName, setLastName] = useState(patient?.lastName ?? '');
  const [firstName, setFirstName] = useState(patient?.firstName ?? '');
  const [middleName, setMiddleName] = useState(patient?.middleName ?? '');
  const [birthDate, setBirthDate] = useState(patient?.birthDate ?? '');
  const [withCourse, setWithCourse] = useState(true);
  const [course, setCourse] = useState<CourseValues>(DEFAULT_COURSE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready =
    lastName.trim() !== '' &&
    firstName.trim() !== '' &&
    birthDate !== '' &&
    (editing || !withCourse || courseFieldsFilled(course));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body = {
        lastName,
        firstName,
        middleName: middleName.trim() === '' ? null : middleName,
        birthDate,
      };
      const card = patient
        ? await patientsApi.update(patient.id, body)
        : await patientsApi.create({ ...body, course: withCourse ? valuesToBody(course) : null });
      onSaved(card);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить');
      setBusy(false);
    }
  }

  return (
    <Modal
      title={editing ? 'Редактирование пациента' : 'Новый пациент'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button className="btn btn-primary" onClick={save} disabled={!ready || busy}>
            {busy ? 'Сохранение…' : editing ? 'Сохранить' : 'Добавить'}
          </button>
        </>
      }
    >
      {error && <div className="pat-banner pat-banner-error">{error}</div>}

      <div className="pat-field">
        <label htmlFor="pat-last">Фамилия</label>
        <input id="pat-last" className="pat-input" value={lastName} onChange={(e) => setLastName(e.target.value)} autoFocus />
      </div>
      <div className="pat-grid-2">
        <div className="pat-field">
          <label htmlFor="pat-first">Имя</label>
          <input id="pat-first" className="pat-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </div>
        <div className="pat-field">
          <label htmlFor="pat-middle">Отчество</label>
          <input id="pat-middle" className="pat-input" value={middleName} onChange={(e) => setMiddleName(e.target.value)} />
        </div>
      </div>
      <div className="pat-field">
        <label htmlFor="pat-birth">Дата рождения</label>
        <input
          id="pat-birth"
          className="pat-input"
          type="date"
          min="1900-01-01"
          max={today()}
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
        />
      </div>

      {!editing && (
        <div className="pat-section">
          <label className="pat-check">
            <input type="checkbox" checked={withCourse} onChange={(e) => setWithCourse(e.target.checked)} />
            Сразу назначить курс электрофореза
          </label>
          {withCourse && <CourseFields values={course} onChange={setCourse} />}
        </div>
      )}
    </Modal>
  );
}
