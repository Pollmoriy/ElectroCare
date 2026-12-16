import { useCallback, useEffect, useState } from 'react';
import { settingsApi } from './settingsApi';
import type { SettingsData } from './types';

export function useSettings() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await settingsApi.get());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить настройки');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, setData, error, reload: load };
}
