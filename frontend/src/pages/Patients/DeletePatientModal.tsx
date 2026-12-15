import { useEffect, useState } from 'react';
import ConfirmModal from './ConfirmModal';
import Modal from './Modal';
import { patientsApi } from './patientsApi';
import type { PatientCard } from './types';

interface Props {
  patientId: number;
  patientName: string;
  onClose: () => void;
  onDeleted: () => void;
}

/** Перед удалением показываем, какие связанные данные исчезнут вместе с пациентом. */
export default function DeletePatientModal({ patientId, patientName, onClose, onDeleted }: Props) {
  const [card, setCard] = useState<PatientCard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    patientsApi
      .get(patientId)
      .then(setCard)
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Не удалось загрузить данные'));
  }, [patientId]);

  if (loadError || !card) {
    return (
      <Modal title="Удаление пациента" onClose={onClose} width={500}>
        {loadError ? <div className="pat-banner pat-banner-error">{loadError}</div> : <p>Загрузка…</p>}
      </Modal>
    );
  }

  const r = card.related;
  const hasData = r.courses + r.appointments + r.sessions > 0;

  return (
    <ConfirmModal
      title="Удалить пациента?"
      confirmText="Удалить"
      danger
      blocked={r.busyNow}
      onClose={onClose}
      onConfirm={async () => {
        await patientsApi.remove(patientId);
        onDeleted();
      }}
    >
      <p className="pat-confirm-text">
        <b>{patientName}</b> будет удалён из базы.
      </p>
      {r.busyNow ? (
        <div className="pat-banner pat-banner-error">
          Сейчас у пациента идёт процедура или аппарат ещё не освобождён. Удалить можно после завершения.
        </div>
      ) : hasData ? (
        <>
          <p className="pat-confirm-text">Вместе с ним безвозвратно удалятся:</p>
          <ul className="pat-confirm-list">
            {r.courses > 0 && <li>курсы процедур: {r.courses}</li>}
            {r.appointments > 0 && <li>записи в расписании: {r.appointments}</li>}
            {r.sessions > 0 && <li>история процедур: {r.sessions}</li>}
          </ul>
        </>
      ) : (
        <p className="pat-confirm-text">Связанных записей у пациента нет.</p>
      )}
    </ConfirmModal>
  );
}
