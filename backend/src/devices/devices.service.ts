import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { db } from '../../prisma/db.js';
import { getLimits, getSetting, getSettingsByPrefix, setSetting, type Limits } from '../settings/limits.js';
import {
  COMMANDS,
  INFINITE,
  INFINITE_SEC,
  INITIAL_SETTINGS,
  INTERVALS,
  PROBE_LIMIT,
  STEP_MA,
  cycleInterval,
  rampCurrent,
  resetKeepCircuit,
  stepCurrent,
  toggleRange,
  type DeviceCommand,
  type DeviceSettings,
  type DeviceSound,
  type RangeMa,
} from './device-firmware.js';
import { CommandDto } from './dto/command.dto.js';
import { CreateDeviceDto } from './dto/create-device.dto.js';
import { UpdateDeviceDto } from './dto/update-device.dto.js';
import { AssignDto } from './dto/session-actions.dto.js';
import type {
  AssignmentDto,
  AvailableAppointmentDto,
  DeviceDto,
  HistoryItemDto,
  PatientBrief,
  RemoteDto,
  RoomDto,
  SessionDto,
} from './devices.types.js';

// Незавершённая процедура = всё, что ещё не «Завершено» и не «Остановлено»
const ACTIVE_STATUSES = ['WAITING', 'CONNECTING', 'READY', 'RUNNING', 'PAUSED', 'TIME_EXPIRED'] as const;
const OPEN_APPOINTMENT = ['SCHEDULED', 'IN_PROGRESS'] as const;
// «Настоящая» процедура — на аппарате реально идёт ток или ждёт подтверждения врача.
const REAL_STATUSES = ['RUNNING', 'PAUSED', 'TIME_EXPIRED'];
// «Заготовка» процедуры, которая ещё не запускалась. Она не должна ничего блокировать.
const PRE_START_STATUSES = ['WAITING', 'CONNECTING', 'READY'];

const fmt = (n: number) => String(n).replace('.', ',');

type ApptTimes = { status: string; startsAt: Date; durationMin: number };

/** Запись «живая»: процедура идёт, либо запланированная запись ещё не закончилась по времени. */
function isLive(a: ApptTimes): boolean {
  if (a.status === 'IN_PROGRESS') return true;
  return a.status === 'SCHEDULED' && a.startsAt.getTime() + a.durationMin * 60000 >= Date.now();
}

type PatientRow = { id: number; lastName: string; firstName: string; middleName: string | null };

function shortName(p: PatientRow): PatientBrief {
  const initials = [p.firstName, p.middleName]
    .filter((s): s is string => !!s)
    .map((s) => `${s[0]}.`)
    .join(' ');
  return { id: p.id, shortName: `${p.lastName} ${initials}`.trim() };
}

type SessionRow = {
  id: number;
  deviceId: number;
  status: string;
  appointmentId: number;
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationSec: number;
  elapsedSec: number;
  lastResumedAt: Date | null;
  endedAt: Date | null;
};

/** Сколько секунд процедура уже идёт (с учётом текущего «забега» таймера). */
function elapsedNow(s: SessionRow): number {
  const running =
    s.status === 'RUNNING' && s.lastResumedAt
      ? Math.floor((Date.now() - s.lastResumedAt.getTime()) / 1000)
      : 0;
  return Math.min(s.durationSec, s.elapsedSec + running);
}

@Injectable()
export class DevicesService {
  // ---------- чтение ----------

  async findAll(): Promise<DeviceDto[]> {
    const devices = await db.orm.public.Device.include('room').orderBy((d) => d.id.asc()).all();
    const [sessions, appointments] = await Promise.all([
      this.activeSessions(),
      db.orm.public.Appointment.where((a) => a.status.in([...OPEN_APPOINTMENT]))
        .where((a) => a.deviceId.isNotNull())
        .include('patient')
        .include('course')
        .orderBy((a) => a.startsAt.asc())
        .all(),
    ]);
    const limits = await getLimits();
    const states = await getSettingsByPrefix('device-state:'); // что выставлено на каждом приборе кнопками
    await this.settleRamps(devices, sessions, states);
    // Просроченные записи («пациент вчера не пришёл») аппарату не назначены — их нужно записать заново
    const live = appointments.filter(isLive);
    return devices.map((d) => {
      const session = sessions.find((s) => s.deviceId === d.id && REAL_STATUSES.includes(s.status)) ?? null;
      const appt = live.find((a) => a.deviceId === d.id) ?? null;
      return this.toDto(d, session, appt, limits, this.parseState(states.get(`device-state:${d.id}`)));
    });
  }

  async findOne(id: number): Promise<DeviceDto> {
    const all = await this.findAll();
    const found = all.find((d) => d.id === id);
    if (!found) throw new NotFoundException(`Устройство #${id} не найдено`);
    return found;
  }

  async history(id: number): Promise<HistoryItemDto[]> {
    await this.getRow(id);
    const rows = await db.orm.public.Session.where({ deviceId: id })
      .where((s) => s.status.in(['COMPLETED', 'STOPPED']))
      .include('patient')
      .orderBy((s) => s.createdAt.desc())
      .limit(10)
      .all();
    return rows.map((s) => ({
      id: s.id,
      endedAt: s.endedAt?.toISOString() ?? null,
      startedAt: s.startedAt?.toISOString() ?? null,
      patient: shortName(s.patient!),
      currentMa: s.currentMa,
      durationSec: s.durationSec,
      status: s.status,
    }));
  }

  async rooms(): Promise<RoomDto[]> {
    return db.orm.public.Room.orderBy((r) => r.name.asc()).all();
  }

  /** Записи, к которым ещё не привязан аппарат — для окна «Привязать пациента». */
  async availableAppointments(): Promise<AvailableAppointmentDto[]> {
    const rows = await db.orm.public.Appointment.where({ status: 'SCHEDULED' })
      .where((a) => a.deviceId.isNull())
      .include('patient')
      .include('course')
      .include('room')
      .orderBy((a) => a.startsAt.asc())
      .limit(50)
      .all();
    return rows.filter(isLive).map((a) => ({ ...this.toAssignment(a), room: a.room!.name }));
  }

  // ---------- CRUD устройства ----------

  async create(dto: CreateDeviceDto): Promise<DeviceDto> {
    const name = dto.name?.trim();
    const code = dto.code?.trim();
    if (!name || !code) throw new BadRequestException('Укажите название и код устройства');
    await this.assertCodeFree(code);
    const created = await db.orm.public.Device.create({
      name,
      code,
      roomId: dto.roomId ?? null,
      isSimulated: dto.isSimulated ?? true,
    });
    return this.findOne(created.id);
  }

  async update(id: number, dto: UpdateDeviceDto): Promise<DeviceDto> {
    await this.getRow(id);
    const data: { name?: string; code?: string; roomId?: number | null } = {};
    if (dto.name !== undefined) {
      if (!dto.name.trim()) throw new BadRequestException('Название не может быть пустым');
      data.name = dto.name.trim();
    }
    if (dto.code !== undefined) {
      const code = dto.code.trim();
      if (!code) throw new BadRequestException('Код не может быть пустым');
      await this.assertCodeFree(code, id);
      data.code = code;
    }
    if (dto.roomId !== undefined) data.roomId = dto.roomId;
    if (Object.keys(data).length > 0) {
      await db.orm.public.Device.where({ id }).update(data);
    }
    return this.findOne(id);
  }

  async remove(id: number): Promise<{ deleted: true }> {
    await this.getRow(id);
    if (await db.orm.public.Session.where({ deviceId: id }).first()) {
      throw new ConflictException('У устройства есть история процедур — удалить нельзя');
    }
    await db.transaction(async (tx) => {
      await tx.orm.public.Appointment.where({ deviceId: id }).updateAll({ deviceId: null });
      await tx.orm.public.Device.where({ id }).delete();
    });
    return { deleted: true };
  }

  // ---------- подключение (демо: меняем только статус в БД) ----------

  async connect(id: number): Promise<DeviceDto> {
    await this.getRow(id);
    await db.orm.public.Device.where({ id }).update({ connectionStatus: 'CONNECTED' });
    return this.findOne(id);
  }

  async disconnect(id: number): Promise<DeviceDto> {
    await this.getRow(id);
    const s = await this.currentSession(id);
    if (s && (s.status === 'RUNNING' || s.status === 'PAUSED' || s.status === 'TIME_EXPIRED')) {
      throw new ConflictException('Нельзя отключить аппарат, пока процедура не завершена');
    }
    await db.orm.public.Device.where({ id }).update({ connectionStatus: 'DISCONNECTED' });
    return this.findOne(id);
  }

  // ---------- привязка пациента ----------

  async assign(id: number, dto: AssignDto): Promise<DeviceDto> {
    await this.getRow(id);
    const appt = await db.orm.public.Appointment.where({ id: dto.appointmentId }).first();
    if (!appt) throw new NotFoundException('Запись не найдена');
    if (appt.status !== 'SCHEDULED') {
      throw new ConflictException('Привязать аппарат можно только к запланированной записи');
    }
    if (!isLive(appt)) {
      throw new ConflictException('Время этой записи уже прошло. Запишите пациента заново на странице «Расписание»');
    }
    // аппарат не может быть назначен двум пациентам на одно и то же время
    const others = await db.orm.public.Appointment.where((a) => a.status.in([...OPEN_APPOINTMENT]))
      .where({ deviceId: id })
      .include('patient')
      .all();
    const start = appt.startsAt.getTime();
    const end = start + appt.durationMin * 60000;
    for (const o of others) {
      if (o.id === appt.id || !isLive(o)) continue;
      const os = o.startsAt.getTime();
      if (os < end && os + o.durationMin * 60000 > start) {
        const who = o.patient ? ` — ${shortName(o.patient).shortName}` : '';
        throw new ConflictException(`Этот аппарат уже назначен на это время${who}`);
      }
    }
    await db.orm.public.Appointment.where({ id: appt.id }).update({ deviceId: id });
    return this.findOne(id);
  }

  async unassign(id: number, dto: AssignDto): Promise<DeviceDto> {
    await this.getRow(id);
    const appt = await db.orm.public.Appointment.where({ id: dto.appointmentId }).first();
    if (!appt || appt.deviceId !== id) throw new NotFoundException('Запись не привязана к этому аппарату');
    if (appt.status !== 'SCHEDULED') {
      throw new ConflictException('Нельзя отвязать аппарат от записи, которая уже идёт');
    }
    await db.orm.public.Appointment.where({ id: appt.id }).update({ deviceId: null });
    return this.findOne(id);
  }

  // ---------- процедура на аппарате ----------

  /** Нажатие кнопки на пульте. Приложение только пересылает нажатие — как поведёт себя прибор, решают правила из device-firmware.ts. */
  async command(id: number, dto: CommandDto): Promise<DeviceDto> {
    const command = dto?.command as DeviceCommand;
    if (!COMMANDS.includes(command)) throw new BadRequestException('Неизвестная кнопка');
    const device = await this.getRow(id);
    if (device.connectionStatus !== 'CONNECTED') {
      throw new ConflictException('Аппарат не подключён. Сначала нажмите «Подключить»');
    }

    const sessions = await this.activeSessions(); // заодно убирает «залежавшиеся» заготовки процедур
    const session = sessions.find((s) => s.deviceId === id && REAL_STATUSES.includes(s.status)) ?? null;
    const state = await this.loadState(id);
    const limits = await getLimits();
    const live = await this.liveAppointments(id);
    const appt = live[0] ?? null;
    const procedure = session && session.status !== 'TIME_EXPIRED' ? session : null; // процедура идёт (ток формируется или обрыв цепи)
    const infinite = !!procedure && procedure.durationSec >= INFINITE_SEC; // «по часам врача»
    let sound: DeviceSound = 'short'; // каждое нажатие сопровождается коротким сигналом, если ниже не сказано иное

    switch (command) {
      case 'START': {
        // Старт включает таймер установки времени. Повторное нажатие, как и нажатие во время процедуры, прибор игнорирует — без звука.
        if (procedure || state.started) {
          sound = null;
          break;
        }
        if (!appt) throw new ConflictException('Сначала привяжите пациента к аппарату');
        state.started = true;
        state.interval = this.infiniteAllowed(limits) ? INFINITE : null;
        await this.saveState(id, state);
        break;
      }
      case 'TIME': {
        if (!state.started || procedure) {
          sound = null; // пока не нажат «Старт» (и во время процедуры) кнопка «Время» не действует
          break;
        }
        if (!appt) throw new ConflictException('Сначала привяжите пациента к аппарату');
        const allowed = this.allowedIntervals(limits, appt.durationMin);
        if (allowed.length === 0) throw new ConflictException(this.noIntervalMessage(limits, appt.durationMin));
        state.interval = cycleInterval(state.interval, allowed);
        await this.saveState(id, state);
        break;
      }
      case 'RANGE': {
        if (procedure) {
          // Попытка переключить диапазон во время процедуры равносильна «Стоп»
          return this.withSound(infinite ? await this.completeSession(id, procedure) : await this.stopSession(id), 'finish');
        }
        const target = toggleRange(state.range);
        if (target === 50 && limits.maxCurrentMa <= 5) {
          throw new ConflictException(`В настройках предел тока ${fmt(limits.maxCurrentMa)} мА — диапазон 50 мА недоступен`);
        }
        if (target === 5 && limits.minCurrentMa > 5) {
          throw new ConflictException(`В настройках минимальный ток ${fmt(limits.minCurrentMa)} мА — диапазон 5 мА не подходит`);
        }
        state.range = target;
        await this.saveState(id, state);
        break;
      }
      case 'PLUS':
      case 'MINUS': {
        const direction = command === 'PLUS' ? 1 : -1;
        if (session?.status === 'TIME_EXPIRED') {
          sound = null;
          break;
        }
        if (procedure) {
          if (procedure.status === 'PAUSED') break; // обрыв цепи — ток нулевой, кнопки ничего не меняют
          const range = this.rangeOf(state, procedure);
          const base = this.currentOf(procedure, state); // если ток плавно рос — продолжаем с того места, где он сейчас
          const { value } = stepCurrent(base, range, direction, !!dto.fast, limits.maxCurrentMa);
          await db.orm.public.Session.where({ id: procedure.id }).update({ currentMa: value });
          if (state.ramp) {
            state.ramp = null; // ручное нажатие отменяет плавный подъём
            await this.saveState(id, state);
          }
          break;
        }
        // Процедуры ещё нет
        if (!state.circuit) {
          // Пациент не подключён: ток не формируется. На 4-м нажатии «+» (0,08 мА) прибор подаёт длинный сигнал.
          state.probe = direction === 1 ? Math.min(PROBE_LIMIT, state.probe + 1) : Math.max(0, state.probe - 1);
          await this.saveState(id, state);
          if (direction === 1 && state.probe >= PROBE_LIMIT) sound = 'long';
          break;
        }
        if (direction === -1) break; // ток нулевой — уменьшать нечего
        // Пациент подключён, врач нажал «+» → формируется ток, процедура начинается
        if (!state.started) throw new ConflictException('Сначала нажмите «Старт» и выберите время кнопкой «Время»');
        if (state.interval === null) throw new ConflictException('Выберите время кнопкой «Время»');
        await this.beginProcedure(id, state, limits, sessions, live);
        break;
      }
      case 'SET_CURRENT': {
        // Врач выбирает нужное число, а прибор сам плавно доводит до него ток
        const wanted = Number(dto.targetMa);
        if (!Number.isFinite(wanted)) throw new BadRequestException('Укажите ток числом');
        if (session?.status === 'TIME_EXPIRED') {
          sound = null;
          break;
        }
        if (procedure?.status === 'PAUSED') throw new ConflictException('Сначала восстановите контакт электродов');
        const range = procedure ? this.rangeOf(state, procedure) : state.range;
        const step = STEP_MA[range];
        const top = Math.min(range, limits.maxCurrentMa);
        const target = Math.round((Math.round(wanted / step) * step) * 100) / 100;
        if (target <= 0) throw new BadRequestException('Ток должен быть больше нуля');
        if (target > top + 1e-9) {
          throw new BadRequestException(`На диапазоне ${range} мА ток не может быть больше ${fmt(top)} мА. Другой диапазон выбирают кнопкой «Диапазон».`);
        }
        if (procedure) {
          const now = this.currentOf(procedure, state);
          await db.orm.public.Session.where({ id: procedure.id }).update({ currentMa: now });
          state.ramp = { from: now, to: target, at: Date.now() };
        } else {
          if (!state.started) throw new ConflictException('Сначала нажмите «Старт» и выберите время кнопкой «Время»');
          if (state.interval === null) throw new ConflictException('Выберите время кнопкой «Время»');
          await this.beginProcedure(id, state, limits, sessions, live, 0); // процедура началась, ток поднимается с нуля
          state.ramp = { from: 0, to: target, at: Date.now() };
        }
        await this.saveState(id, state);
        break;
      }
      case 'PATIENT_CONNECT': {
        // Контакт электродов восстановлен: ток возвращается к прежнему значению, время продолжает идти
        sound = null;
        if (session?.status !== 'PAUSED') break;
        state.circuit = true;
        await this.saveState(id, state);
        await db.orm.public.Session.where({ id: session.id }).update({ status: 'RUNNING', lastResumedAt: new Date() });
        await this.notify(`Контакт восстановлен: ${device.code}, ${session.patient ? shortName(session.patient).shortName : 'пациент'}. Ток возвращён, время продолжается.`, 'CIRCUIT_RESTORED');
        break;
      }
      case 'PATIENT_DISCONNECT': {
        // Обрыв цепи: ток падает до нуля, отсчёт времени останавливается, а врач получает уведомление
        sound = null;
        if (session?.status !== 'RUNNING') break;
        const now = this.currentOf(session, state);
        state.circuit = false;
        state.ramp = null;
        await this.saveState(id, state);
        await db.orm.public.Session.where({ id: session.id }).update({
          status: 'PAUSED',
          currentMa: now,
          elapsedSec: elapsedNow(session),
          lastResumedAt: null,
        });
        await this.notify(`Обрыв цепи: ${device.code}, ${session.patient ? shortName(session.patient).shortName : 'пациент'}. Ток отключён, время остановлено. Проверьте электроды.`, 'CIRCUIT_BREAK');
        break;
      }
      case 'STOP': {
        if (session?.status === 'TIME_EXPIRED') {
          throw new ConflictException('Время процедуры истекло. Снимите аппарат и нажмите «Подтвердить завершение»');
        }
        if (procedure) {
          // «По часам врача»: врач сам решает, когда закончить, — процедура засчитывается.
          // Остальные режимы: досрочная остановка, процедура не засчитывается.
          return this.withSound(infinite ? await this.completeSession(id, procedure) : await this.stopSession(id), 'finish');
        }
        if (!state.started) {
          sound = null; // пока «Старт» не нажимали, «Стоп» не действует
          break;
        }
        await this.saveState(id, resetKeepCircuit(state)); // исходное состояние: индикаторы времени гаснут
        break;
      }
    }
    return this.withSound(await this.findOne(id), sound);
  }

  private withSound(device: DeviceDto, sound: DeviceSound): DeviceDto {
    return { ...device, remote: { ...device.remote, sound } };
  }

  /** Врач нажал «+» при подключённом пациенте: ток пошёл, процедура началась, время отсчитывается. */
  private async beginProcedure(
    id: number,
    state: DeviceSettings,
    limits: Limits,
    sessions: Awaited<ReturnType<DevicesService['activeSessions']>>,
    live: Awaited<ReturnType<DevicesService['liveAppointments']>>,
    startMa?: number,
  ) {
    const appt = live[0];
    if (!appt) {
      const stale = await db.orm.public.Appointment.where((a) => a.status.in([...OPEN_APPOINTMENT]))
        .where({ deviceId: id })
        .all();
      if (stale.length > 0) {
        throw new ConflictException('Время записи уже прошло. Запишите пациента заново на странице «Расписание»');
      }
      throw new BadRequestException('К аппарату не привязан пациент');
    }

    // Мешает только процедура, которая реально идёт у этого пациента на другом аппарате
    if (sessions.some((s) => s.patientId === appt.patientId && REAL_STATUSES.includes(s.status))) {
      throw new ConflictException('У пациента уже идёт процедура на другом аппарате');
    }

    const interval = state.interval!;
    if (!this.allowedIntervals(limits, appt.durationMin).includes(interval)) {
      throw new ConflictException(`Выбранное время не подходит: ${this.noIntervalMessage(limits, appt.durationMin)}`);
    }

    // «Заготовки» процедур этого пациента и этого аппарата больше не нужны — убираем, чтобы не мешали
    for (const s of sessions) {
      if ((s.deviceId === id || s.patientId === appt.patientId) && PRE_START_STATUSES.includes(s.status)) {
        await db.orm.public.Session.where({ id: s.id }).delete();
      }
    }

    const first = startMa ?? stepCurrent(0, state.range, 1, false, limits.maxCurrentMa).value;
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx.orm.public.Session.create({
        appointmentId: appt.id,
        patientId: appt.patientId,
        courseId: appt.courseId,
        deviceId: id,
        status: 'RUNNING',
        currentMa: first,
        freqMinHz: appt.course!.freqMinHz, // частота у этого прибора не настраивается — поле осталось для совместимости
        freqMaxHz: appt.course!.freqMaxHz,
        durationSec: interval === INFINITE ? INFINITE_SEC : interval * 60,
        elapsedSec: 0,
        startedAt: now,
        lastResumedAt: now,
      });
      await tx.orm.public.Appointment.where({ id: appt.id }).update({ status: 'IN_PROGRESS' });
    });
  }

  /** «По часам врача»: врач закончил процедуру кнопкой «Стоп» — она засчитывается в курс. */
  private async completeSession(id: number, s: SessionRow): Promise<DeviceDto> {
    const state = await this.loadState(id);
    const finalMa = this.currentOf(s, state);
    const now = new Date();
    await db.transaction(async (tx) => {
      const session = await tx.orm.public.Session.where({ id: s.id }).firstOrThrow();
      await tx.orm.public.Session.where({ id: s.id }).update({
        status: 'COMPLETED',
        currentMa: finalMa,
        elapsedSec: elapsedNow(s),
        lastResumedAt: null,
        endedAt: now,
        confirmedAt: now,
      });
      await tx.orm.public.Appointment.where({ id: s.appointmentId }).update({ status: 'COMPLETED' });
      const course = await tx.orm.public.Course.where({ id: session.courseId }).firstOrThrow();
      const done = course.completedProcedures + 1;
      await tx.orm.public.Course.where({ id: course.id }).update({
        completedProcedures: done,
        status: done >= course.totalProcedures ? 'COMPLETED' : course.status,
      });
    });
    await this.saveState(id, resetKeepCircuit(state));
    return this.findOne(id);
  }

  /** Уведомление врачу от устройства (появится в колокольчике). Учитывает, включены ли уведомления. */
  private async notify(message: string, type: string): Promise<void> {
    try {
      const user = await db.orm.public.User.orderBy((u) => u.id.asc()).first();
      const settings = user ? await db.orm.public.UserSettings.where({ userId: user.id }).first() : null;
      if (settings && !settings.notifyTimerFinished && !settings.notifyMissed) return; // врач выключил уведомления
      await db.orm.public.Notification.create({ userId: user?.id ?? null, type: `${type}:${Date.now()}`, message });
    } catch {
      // уведомление не получилось создать — процедуру из-за этого не ломаем
    }
  }

  /** Диапазон, в котором сейчас работает процедура (на старых записях определяем по току). */
  private rangeOf(state: DeviceSettings, s: SessionRow): RangeMa {
    return s.currentMa > 5 || (state.ramp && state.ramp.to > 5) ? 50 : state.range;
  }

  /** Ток на выходе сейчас: если врач задал число, ток плавно растёт, и здесь считается, докуда он уже дошёл. */
  private currentOf(s: SessionRow | null, state: DeviceSettings): number {
    if (!s) return 0;
    if (s.status === 'RUNNING' && state.ramp) return rampCurrent(state.ramp, Date.now(), this.rangeOf(state, s)).value;
    return s.currentMa;
  }

  /** Когда ток дошёл до нужного значения — записываем его в процедуру и убираем «подъём». */
  private async settleRamps(
    devices: { id: number }[],
    sessions: SessionRow[],
    states: Map<string, string>,
  ): Promise<void> {
    for (const d of devices) {
      const s = sessions.find((x) => x.deviceId === d.id && x.status === 'RUNNING');
      const key = `device-state:${d.id}`;
      if (!s || !states.has(key)) continue;
      const st = this.parseState(states.get(key));
      if (!st.ramp) continue;
      const r = rampCurrent(st.ramp, Date.now(), this.rangeOf(st, s));
      if (!r.done) continue;
      await db.orm.public.Session.where({ id: s.id }).update({ currentMa: r.value });
      s.currentMa = r.value;
      st.ramp = null;
      await this.saveState(d.id, st);
      states.set(key, JSON.stringify(st));
    }
  }

  /** У прибора нет кнопки паузы: время останавливается только при обрыве цепи. Методы оставлены, чтобы старые кнопки не ломали сервер. */
  async pauseSession(_id: number): Promise<DeviceDto> {
    throw new ConflictException('У этого прибора нет паузы. Чтобы прекратить ток, нажмите «Стоп»');
  }

  async resumeSession(_id: number): Promise<DeviceDto> {
    throw new ConflictException('У этого прибора нет паузы. Чтобы прекратить ток, нажмите «Стоп»');
  }

  /** Таймеры, дошедшие до нуля, переводит в «Время истекло». Его вызывают уведомления. */
  async syncExpired(): Promise<void> {
    await this.activeSessions();
  }

  /**
   * «Стоп» с экрана (кнопка на главной, «Не засчитывать»): в режиме «по часам врача» врач сам решает, когда закончить, —
   * процедура засчитывается; во всех остальных случаях это досрочная остановка без зачёта.
   */
  async stopProcedure(id: number): Promise<DeviceDto> {
    const s = await this.requireSession(id, ['RUNNING', 'PAUSED', 'TIME_EXPIRED'], 'Остановить можно только идущую процедуру');
    if (s.status !== 'TIME_EXPIRED' && s.durationSec >= INFINITE_SEC) return this.completeSession(id, s);
    return this.stopSession(id);
  }

  /** Досрочная остановка. В курс не засчитывается, запись снова становится «запланированной». */
  async stopSession(id: number): Promise<DeviceDto> {
    const s = await this.requireSession(
      id,
      ['RUNNING', 'PAUSED', 'TIME_EXPIRED'],
      'Остановить можно только идущую процедуру',
    );
    const finalMa = this.currentOf(s, await this.loadState(id)); // в историю — ток, до которого дошли
    await db.transaction(async (tx) => {
      await tx.orm.public.Session.where({ id: s.id }).update({
        status: 'STOPPED',
        currentMa: finalMa,
        elapsedSec: elapsedNow(s),
        lastResumedAt: null,
        endedAt: new Date(),
      });
      await tx.orm.public.Appointment.where({ id: s.appointmentId }).update({ status: 'SCHEDULED' });
    });
    await this.saveState(id, resetKeepCircuit(await this.loadState(id))); // «Стоп»: прибор в исходное состояние, индикаторы гаснут
    return this.findOne(id);
  }

  /** Врач подтверждает, что процедура фактически завершена → курс получает +1. */
  async confirmSession(id: number): Promise<DeviceDto> {
    const s = await this.requireSession(
      id,
      ['TIME_EXPIRED'],
      'Подтвердить можно только процедуру, у которой истекло время',
    );
    await db.transaction(async (tx) => {
      const session = await tx.orm.public.Session.where({ id: s.id }).firstOrThrow();
      await tx.orm.public.Session.where({ id: s.id }).update({
        status: 'COMPLETED',
        confirmedAt: new Date(),
      });
      await tx.orm.public.Appointment.where({ id: s.appointmentId }).update({ status: 'COMPLETED' });
      const course = await tx.orm.public.Course.where({ id: session.courseId }).firstOrThrow();
      const done = course.completedProcedures + 1;
      await tx.orm.public.Course.where({ id: course.id }).update({
        completedProcedures: done,
        status: done >= course.totalProcedures ? 'COMPLETED' : course.status,
      });
    });
    await this.saveState(id, resetKeepCircuit(await this.loadState(id)));
    return this.findOne(id);
  }

  // ---------- внутренние помощники ----------

  private async getRow(id: number) {
    const d = await db.orm.public.Device.where({ id }).first();
    if (!d) throw new NotFoundException(`Устройство #${id} не найдено`);
    return d;
  }

  private async assertCodeFree(code: string, exceptId?: number) {
    const same = await db.orm.public.Device.where({ code }).first();
    if (same && same.id !== exceptId) throw new ConflictException(`Код «${code}» уже занят`);
  }

  /** «По часам врача» (без таймера) доступно, только если врач не ограничил время процедуры в «Настройках». */
  private infiniteAllowed(limits: Limits): boolean {
    return limits.maxDurationMin >= INTERVALS[INTERVALS.length - 1]!;
  }

  /** Что можно выбрать кнопкой «Время»: 10–30 мин в пределах из «Настроек» и не дольше записи в расписании (+ «по часам врача»). */
  private allowedIntervals(limits: Limits, appointmentMin: number): number[] {
    const finite: number[] = INTERVALS.filter((v) => v >= limits.minDurationMin && v <= limits.maxDurationMin && v <= appointmentMin);
    return this.infiniteAllowed(limits) ? [INFINITE, ...finite] : finite;
  }

  private noIntervalMessage(limits: Limits, appointmentMin: number): string {
    return (
      `Запись в расписании на ${appointmentMin} мин, а допустимое время по настройкам — ${limits.minDurationMin}–${limits.maxDurationMin} мин ` +
      '(прибор поддерживает 10, 15, 20, 25 и 30). Измените длительность записи в «Расписании» или пределы в «Настройки → Устройства».'
    );
  }

  /** Записи аппарата, которые ещё актуальны (ближайшая — первая). */
  private async liveAppointments(deviceId: number) {
    const rows = await db.orm.public.Appointment.where((a) => a.status.in([...OPEN_APPOINTMENT]))
      .where({ deviceId })
      .include('course')
      .orderBy((a) => a.startsAt.asc())
      .all();
    return rows.filter(isLive);
  }

  private parseState(raw: string | null | undefined): DeviceSettings {
    try {
      const j = JSON.parse(raw ?? '') as Partial<DeviceSettings>;
      const interval = j.interval === INFINITE || (INTERVALS as readonly number[]).includes(j.interval ?? -1) ? (j.interval as number) : null;
      return {
        range: j.range === 50 ? 50 : 5,
        started: j.started === true,
        interval,
        circuit: j.circuit !== false,
        probe: Math.min(PROBE_LIMIT, Math.max(0, Math.round(j.probe ?? 0))),
        ramp:
          j.ramp && Number.isFinite(j.ramp.from) && Number.isFinite(j.ramp.to) && Number.isFinite(j.ramp.at)
            ? { from: j.ramp.from, to: j.ramp.to, at: j.ramp.at }
            : null,
      };
    } catch {
      return { ...INITIAL_SETTINGS };
    }
  }

  private async loadState(id: number): Promise<DeviceSettings> {
    return this.parseState(await getSetting(`device-state:${id}`));
  }

  private async saveState(id: number, state: DeviceSettings): Promise<void> {
    await setSetting(`device-state:${id}`, JSON.stringify(state));
  }

  /** Состояние пульта для экрана: что выставлено, что разрешено, какой ток сейчас на выходе. */
  private remote(
    state: DeviceSettings,
    s: SessionRow | null,
    a: Parameters<DevicesService['toAssignment']>[0] | null,
    limits: Limits,
  ): RemoteDto {
    const range: RangeMa = s ? this.rangeOf(state, s) : state.range;
    const maxMa = Math.min(range, limits.maxCurrentMa);
    const flowing = s?.status === 'RUNNING'; // ток формируется
    const set = this.currentOf(s, state); // установленное значение (при обрыве цепи на выходе ноль, но прибор его помнит)
    const allowed = a ? this.allowedIntervals(limits, a.durationMin) : [];
    return {
      range,
      stepMa: STEP_MA[range],
      maxMa,
      started: state.started || !!s,
      interval: s ? (s.durationSec >= INFINITE_SEC ? INFINITE : Math.round(s.durationSec / 60)) : state.interval,
      allowedIntervals: allowed.filter((v) => v !== INFINITE),
      infiniteAllowed: this.infiniteAllowed(limits),
      circuit: s?.status !== 'PAUSED',
      currentMa: flowing ? set : 0,
      setMa: set,
      atLimit: flowing && set >= maxMa - 1e-9,
      circuitBroken: s?.status === 'PAUSED',
      targetMa: flowing && state.ramp ? state.ramp.to : null,
      infinite: !!s && s.durationSec >= INFINITE_SEC,
      sound: null,
    };
  }

  /** Все незавершённые процедуры. Если таймер уже истёк — переводим в «Время истекло». */
  private async activeSessions() {
    const found = await db.orm.public.Session.where((s) => s.status.in([...ACTIVE_STATUSES]))
      .include('patient')
      .include('appointment')
      .all();
    // Заготовки, которые так и не запустились, а запись уже отменена, перенесена или просрочена, — удаляем,
    // иначе пациент «застревает» на старом аппарате и новую процедуру не запустить.
    const rows = [];
    for (const s of found) {
      const stale =
        PRE_START_STATUSES.includes(s.status) &&
        (!s.appointment || !isLive(s.appointment) || s.appointment.deviceId !== s.deviceId);
      if (stale) {
        await db.orm.public.Session.where({ id: s.id }).delete();
      } else {
        rows.push(s);
      }
    }
    for (const s of rows) {
      if (s.status === 'RUNNING' && elapsedNow(s) >= s.durationSec) {
        const endedAt = new Date();
        const st = await this.loadState(s.deviceId);
        const finalMa = this.currentOf(s, st); // ток, который был на момент окончания, останется в истории
        await db.orm.public.Session.where({ id: s.id }).update({
          status: 'TIME_EXPIRED',
          currentMa: finalMa,
          elapsedSec: s.durationSec,
          lastResumedAt: null,
          endedAt,
        });
        s.status = 'TIME_EXPIRED';
        s.currentMa = finalMa;
        s.elapsedSec = s.durationSec;
        s.lastResumedAt = null;
        await this.saveState(s.deviceId, resetKeepCircuit(await this.loadState(s.deviceId))); // по истечении времени все индикаторы гаснут
      }
    }
    return rows;
  }

  private async currentSession(deviceId: number) {
    return (await this.activeSessions()).find((s) => s.deviceId === deviceId) ?? null;
  }

  private async requireSession(deviceId: number, allowed: string[], message: string) {
    await this.getRow(deviceId);
    const s = await this.currentSession(deviceId);
    if (!s) throw new NotFoundException('На аппарате нет активной процедуры');
    if (!allowed.includes(s.status)) throw new ConflictException(message);
    return s;
  }

  private toAssignment(a: {
    id: number;
    startsAt: Date;
    procedureNumber: number;
    durationMin: number;
    patient: PatientRow | null;
    course: { totalProcedures: number; currentMa: number; freqMinHz: number; freqMaxHz: number; durationMin: number } | null;
  }): AssignmentDto {
    return {
      appointmentId: a.id,
      patient: shortName(a.patient!),
      startsAt: a.startsAt.toISOString(),
      procedureNumber: a.procedureNumber,
      totalProcedures: a.course!.totalProcedures,
      currentMa: a.course!.currentMa,
      freqMinHz: a.course!.freqMinHz,
      freqMaxHz: a.course!.freqMaxHz,
      durationSec: a.durationMin * 60, // длительность записи из расписания
    };
  }

  private toDto(
    d: { id: number; name: string; code: string; isSimulated: boolean; connectionStatus: string; room: { id: number; name: string } | null },
    s: (SessionRow & { patient: PatientRow | null }) | null,
    a: Parameters<DevicesService['toAssignment']>[0] | null,
    limits: Limits,
    state: DeviceSettings,
  ): DeviceDto {
    const session: SessionDto | null = s
      ? {
          id: s.id,
          status: s.status as SessionDto['status'],
          patient: shortName(s.patient!),
          appointmentId: s.appointmentId,
          currentMa: this.currentOf(s, state),
          freqMinHz: s.freqMinHz,
          freqMaxHz: s.freqMaxHz,
          durationSec: s.durationSec,
          elapsedSec: elapsedNow(s),
          remainingSec: Math.max(0, s.durationSec - elapsedNow(s)),
        }
      : null;
    return {
      id: d.id,
      name: d.name,
      code: d.code,
      isSimulated: d.isSimulated,
      connectionStatus: d.connectionStatus as DeviceDto['connectionStatus'],
      room: d.room ? { id: d.room.id, name: d.room.name } : null,
      session,
      assignment: a ? this.toAssignment(a) : null,
      limits,
      remote: this.remote(state, s, a, limits),
    };
  }
}
