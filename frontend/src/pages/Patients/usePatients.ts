import { useCallback, useEffect, useRef, useState } from 'react';
import { patientsApi } from './patientsApi';
import type { PatientListItem } from './types';

/** Список пациентов. Обновляется при открытии страницы и после каждого действия (reload). */
export function usePatients() {
  const [patients, setPatients] = useState<PatientListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    try {
      const list = await patientsApi.list();
      if (!alive.current) return;
      setPatients(list);
      setError(null);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Не удалось загрузить пациентов');
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);

  return { patients, loading, error, reload };
}
