import { useEffect, useState } from 'react';
import AboutCard from './AboutCard';
import AppParamsCard from './AppParamsCard';
import BackupCard from './BackupCard';
import LimitsCard from './LimitsCard';
import NotificationsCard from './NotificationsCard';
import RoomsCard from './RoomsCard';
import { settingsApi } from './settingsApi';
import type { TabId, UserSettings } from './types';
import { useSettings } from './useSettings';
import './SettingsPage.css';

const TABS: { id: TabId; label: string }[] = [
  { id: 'general', label: 'Общие' },
  { id: 'devices', label: 'Устройства' },
  { id: 'notifications', label: 'Уведомления' },
  { id: 'interface', label: 'Интерфейс' },
];

// Страница «Настройки». Переключатели и списки сохраняются сразу, пределы — по кнопке «Сохранить пределы».
export default function SettingsPage() {
  const { data, setData, error, reload } = useSettings();
  const [tab, setTab] = useState<TabId>('general');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    if (savedAt === null) return;
    const t = setTimeout(() => setSavedAt(null), 2500);
    return () => clearTimeout(t);
  }, [savedAt]);

  const change = async (patch: Partial<UserSettings>) => {
    if (!data) return;
    setSaveError(null);
    setData({ ...data, user: { ...data.user, ...patch } }); // сразу показываем, потом подтверждаем сервером
    try {
      setData(await settingsApi.update(patch));
      setSavedAt(Date.now());
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Не удалось сохранить настройку');
      void reload();
    }
  };

  return (
    <div className="set-page">
      <div className="set-head">
        <div>
          <h1 className="page-title">Настройки</h1>
          <p className="page-subtitle">Параметры приложения и устройств</p>
        </div>
        {savedAt !== null && (
          <span className="set-saved" role="status">
            ✓ Сохранено
          </span>
        )}
      </div>

      <div className="set-tabs" role="tablist" aria-label="Разделы настроек">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'is-active' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="set-error" role="alert">
          Нет связи с сервером: {error}
        </div>
      )}
      {saveError && (
        <div className="set-error" role="alert">
          {saveError}
        </div>
      )}
      {!data && !error && <div className="set-loading">Загрузка настроек…</div>}

      {data && (
        <div className="set-grid">
          {tab === 'general' && (
            <>
              <NotificationsCard value={data.user} onChange={change} />
              <AppParamsCard value={data.user} onChange={change} />
              <BackupCard lastBackupAt={data.lastBackupAt} folder={data.backupFolder} onDone={() => void reload()} />
              <AboutCard version={data.version} />
            </>
          )}
          {tab === 'devices' && (
            <>
              <LimitsCard data={data} onSaved={setData} />
              <RoomsCard />
              <section className="card set-card">
                <h2 className="set-solo-title">Подключение аппаратов</h2>
                <p className="set-line">Сейчас приложение работает в демонстрационном режиме: аппараты имитируются, а поиск и подключение происходят программно.</p>
                <p className="set-hint">Добавлять, переименовывать и привязывать аппараты к пациентам можно на странице «Устройства».</p>
              </section>
            </>
          )}
          {tab === 'notifications' && <NotificationsCard value={data.user} onChange={change} detailed />}
          {tab === 'interface' && <AppParamsCard value={data.user} onChange={change} />}
        </div>
      )}
    </div>
  );
}
