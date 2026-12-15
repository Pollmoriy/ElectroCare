import { useState } from 'react';
import Modal from './Modal';
import CourseFields, { DEFAULT_COURSE, courseFieldsFilled, courseToValues, valuesToBody } from './CourseFields';
import type { CourseValues } from './CourseFields';
import { patientsApi } from './patientsApi';
import type { CourseDto, PatientCard } from './types';

interface Props {
  patientId: number;
  /** Если передан курс — изменяем его, иначе назначаем новый. */
  course?: CourseDto;
  onClose: () => void;
  onSaved: (card: PatientCard) => void;
}

export default function CourseFormModal({ patientId, course, onClose, onSaved }: Props) {
  const [values, setValues] = useState<CourseValues>(course ? courseToValues(course) : DEFAULT_COURSE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body = valuesToBody(values);
      const card = course
        ? await patientsApi.updateCourse(patientId, course.id, body)
        : await patientsApi.createCourse(patientId, body);
      onSaved(card);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить');
      setBusy(false);
    }
  }

  return (
    <Modal
      title={course ? 'Изменение курса' : 'Назначить курс'}
      onClose={onClose}
      width={520}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy || !courseFieldsFilled(values)}>
            {busy ? 'Сохранение…' : course ? 'Сохранить' : 'Назначить'}
          </button>
        </>
      }
    >
      {error && <div className="pat-banner pat-banner-error">{error}</div>}
      {course && course.completedProcedures > 0 && (
        <p className="pat-hint">Уже выполнено процедур: {course.completedProcedures}. Меньше этого число процедур задать нельзя.</p>
      )}
      <CourseFields values={values} onChange={setValues} minTotal={course?.completedProcedures ?? 1} />
    </Modal>
  );
}
