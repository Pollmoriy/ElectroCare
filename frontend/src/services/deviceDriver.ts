// Слой работы с аппаратами (раздел 6 ТЗ).
// Сейчас — симулятор. Позже здесь можно подключить реальный протокол
// (Bluetooth / Wi-Fi / USB), не меняя остальной код приложения.

export interface DeviceDriver {
  scan(): Promise<string[]>; // найти устройства
  connect(deviceId: number): Promise<void>;
  disconnect(deviceId: number): Promise<void>;
}

export const simulatedDriver: DeviceDriver = {
  async scan() {
    await new Promise((r) => setTimeout(r, 1000));
    return ['ЭФ-001', 'ЭФ-002', 'ЭФ-003'];
  },
  async connect() {
    await new Promise((r) => setTimeout(r, 800));
  },
  async disconnect() {
    await new Promise((r) => setTimeout(r, 300));
  },
};
