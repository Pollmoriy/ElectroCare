import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { db } from '../../prisma/db.js';
import { assertWithinLimits } from '../settings/limits.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { CreateCourseDto, UpdateCourseDto } from './dto/course.dto.js';
import type {
  CourseDto,
  CourseStatus,
  HistoryItemDto,
  PatientCardDto,
  PatientListItemDto,
  UpcomingDto,
} from './patients.types.js';

// Процедура ещё идёт (или ждёт), пока не «Завершено» и не «Остановлено»
const ACTIVE_STATUSES = ['WAITING', 'CONNECTING', 'READY', 'RUNNING', 'PAUSED', 'TIME_EXPIRED'] as const;

// Значения по умолчанию для нового курса — как на макетах
const DEFAULTS = { name: 'Электрофорез', currentMa: 5, freqMinHz: 15, freqMaxHz: 30, durationMin: 15 };

type PatientRow = { id: number; lastName: string; firstName: string; middleName: string | null; birthDate: Date };
type CourseRow = {
  id: number;
  name: string;
  status: string;
  totalProcedures: number;
  completedProcedures: number;
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationMin: number;
};

const fullName = (p: { lastName: string; firstName: string; middleName: string | null }) =>
  [p.lastName, p.firstName, p.middleName].filter(Boolean).join(' ');

const toDateOnly = (d: Date) => d.toISOString().slice(0, 10);

function ageOf(birth: Date): number {
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < birth.getUTCMonth() ||
    (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

function toCourseDto(c: CourseRow): CourseDto {
  return {
    id: c.id,
    name: c.name,
    status: c.status as CourseStatus,
    totalProcedures: c.totalProcedures,
    completedProcedures: c.completedProcedures,
    currentMa: c.currentMa,
    freqMinHz: c.freqMinHz,
    freqMaxHz: c.freqMaxHz,
    durationMin: c.durationMin,
  };
}

// ---------- проверка данных (сообщения показываются врачу как есть) ----------

function cleanName(value: unknown, label: string, required: boolean): string | null {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!text) {
    if (required) throw new BadRequestException(`Заполните поле «${label}»`);
    return null;
  }
  if (text.length > 60) throw new BadRequestException(`Поле «${label}» слишком длинное`);
  return text;
}

function parseBirthDate(value: unknown): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('Укажите дату рождения');
  }
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || toDateOnly(d) !== value) {
    throw new BadRequestException('Некорректная дата рождения');
  }
  if (d.getTime() > Date.now()) throw new BadRequestException('Дата рождения не может быть в будущем');
  if (d.getUTCFullYear() < 1900) throw new BadRequestException('Проверьте год рождения');
  return d;
}

function intInRange(value: unknown, label: string, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new BadRequestException(`«${label}»: целое число от ${min} до ${max}`);
  }
  return n;
}

function validateParams(p: { currentMa: number; freqMinHz: number; freqMaxHz: number; durationMin: number }) {
  const ma = Number(p.currentMa);
  if (!Number.isFinite(ma) || ma <= 0 || ma > 50) {
    throw new BadRequestException('«Ток»: число больше 0 и не больше 50 мА');
  }
  const freqMin = intInRange(p.freqMinHz, 'Частота от', 1, 1000);
  const freqMax = intInRange(p.freqMaxHz, 'Частота до', 1, 1000);
  if (freqMin > freqMax) throw new BadRequestException('Частота «от» не может быть больше частоты «до»');
  const duration = intInRange(p.durationMin, 'Время процедуры', 1, 60);
  return { currentMa: Math.round(ma * 10) / 10, freqMinHz: freqMin, freqMaxHz: freqMax, durationMin: duration };
}

@Injectable()
export class PatientsService {
  // ---------- список ----------

  async findAll(): Promise<PatientListItemDto[]> {
    const [patients, courses, done] = await Promise.all([
      db.orm.public.Patient.orderBy([(p) => p.lastName.asc(), (p) => p.firstName.asc()]).all(),
      db.orm.public.Course.orderBy((c) => c.id.asc()).all(),
      db.orm.public.Session.where({ status: 'COMPLETED' }).all(),
    ]);

    // последняя подтверждённая процедура каждого пациента
    const last = new Map<number, Date>();
    for (const s of done) {
      const at = s.confirmedAt ?? s.endedAt ?? s.startedAt;
      if (!at) continue;
      const prev = last.get(s.patientId);
      if (!prev || at > prev) last.set(s.patientId, at);
    }

    return patients.map((p) => {
      const mine = courses.filter((c) => c.patientId === p.id);
      // показываем активный курс, а если его нет — самый поздний
      const shown = mine.filter((c) => c.status === 'ACTIVE').at(-1) ?? mine.at(-1) ?? null;
      return {
        id: p.id,
        lastName: p.lastName,
        firstName: p.firstName,
        middleName: p.middleName,
        fullName: fullName(p),
        birthDate: toDateOnly(p.birthDate),
        course: shown ? toCourseDto(shown) : null,
        lastProcedureAt: last.get(p.id)?.toISOString() ?? null,
      };
    });
  }

  // ---------- карточка ----------

  async findOne(id: number): Promise<PatientCardDto> {
    const p = await this.getRow(id);
    const [courses, sessions, appointments, devices, rooms] = await Promise.all([
      db.orm.public.Course.where({ patientId: id }).orderBy((c) => c.id.desc()).all(),
      db.orm.public.Session.where({ patientId: id }).orderBy((s) => s.id.desc()).all(),
      db.orm.public.Appointment.where({ patientId: id }).orderBy((a) => a.startsAt.desc()).all(),
      db.orm.public.Device.all(),
      db.orm.public.Room.all(),
    ]);
    const deviceById = new Map(devices.map((d) => [d.id, d]));
    const roomById = new Map(rooms.map((r) => [r.id, r]));
    const apptById = new Map(appointments.map((a) => [a.id, a]));
    const courseById = new Map(courses.map((c) => [c.id, c]));

    const history: HistoryItemDto[] = sessions
      .filter((s) => s.status === 'COMPLETED' || s.status === 'STOPPED')
      .slice(0, 100)
      .map((s) => {
        const d = deviceById.get(s.deviceId)!;
        const a = apptById.get(s.appointmentId);
        return {
          id: s.id,
          startedAt: s.startedAt?.toISOString() ?? null,
          endedAt: s.endedAt?.toISOString() ?? null,
          procedureNumber: a?.procedureNumber ?? null,
          device: { id: d.id, name: d.name, code: d.code },
          room: a ? (roomById.get(a.roomId)?.name ?? null) : null,
          currentMa: s.currentMa,
          freqMinHz: s.freqMinHz,
          freqMaxHz: s.freqMaxHz,
          durationSec: s.durationSec,
          elapsedSec: s.elapsedSec,
          status: s.status as 'COMPLETED' | 'STOPPED',
        };
      });

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const upcoming: UpcomingDto[] = appointments
      .filter((a) => a.status === 'SCHEDULED' && a.startsAt >= startOfToday)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      .slice(0, 5)
      .map((a) => {
        const d = a.deviceId ? deviceById.get(a.deviceId) : undefined;
        return {
          id: a.id,
          startsAt: a.startsAt.toISOString(),
          procedureNumber: a.procedureNumber,
          totalProcedures: courseById.get(a.courseId)?.totalProcedures ?? 0,
          room: roomById.get(a.roomId)?.name ?? '—',
          device: d ? { id: d.id, name: d.name, code: d.code } : null,
        };
      });

    // оборудование: на чём пациент проходил процедуры + что назначено сейчас
    const currentIds = new Set<number>();
    for (const s of sessions) if ((ACTIVE_STATUSES as readonly string[]).includes(s.status)) currentIds.add(s.deviceId);
    for (const a of appointments) {
      if ((a.status === 'SCHEDULED' || a.status === 'IN_PROGRESS') && a.deviceId) currentIds.add(a.deviceId);
    }
    const usedIds = new Set<number>([...currentIds, ...sessions.map((s) => s.deviceId)]);
    const patientDevices = [...usedIds]
      .map((did) => deviceById.get(did))
      .filter((d): d is NonNullable<typeof d> => !!d)
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((d) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        room: d.roomId ? (roomById.get(d.roomId)?.name ?? null) : null,
        current: currentIds.has(d.id),
      }));

    const active = courses.find((c) => c.status === 'ACTIVE') ?? null;
    return {
      id: p.id,
      lastName: p.lastName,
      firstName: p.firstName,
      middleName: p.middleName,
      fullName: fullName(p),
      birthDate: toDateOnly(p.birthDate),
      age: ageOf(p.birthDate),
      activeCourse: active ? toCourseDto(active) : null,
      pastCourses: courses.filter((c) => c.id !== active?.id).map(toCourseDto),
      upcoming,
      devices: patientDevices,
      history,
      related: {
        courses: courses.length,
        appointments: appointments.length,
        sessions: sessions.length,
        busyNow: this.isBusy(sessions, appointments),
      },
    };
  }

  // ---------- пациент: создание, правка, удаление ----------

  async create(dto: CreatePatientDto): Promise<PatientCardDto> {
    const lastName = cleanName(dto?.lastName, 'Фамилия', true)!;
    const firstName = cleanName(dto?.firstName, 'Имя', true)!;
    const middleName = cleanName(dto?.middleName, 'Отчество', false);
    const birthDate = parseBirthDate(dto?.birthDate);
    await this.assertNoDuplicate(lastName, firstName, middleName, birthDate);

    const courseData = dto.course ? await this.courseValues(dto.course) : null;
    const createdById = await this.currentUserId();

    const id = await db.transaction(async (tx) => {
      const patient = await tx.orm.public.Patient.create({
        lastName,
        firstName,
        middleName,
        birthDate,
        createdById,
      });
      if (courseData) {
        await tx.orm.public.Course.create({
          patientId: patient.id,
          ...courseData,
          completedProcedures: 0,
          status: 'ACTIVE',
          createdById,
        });
      }
      return patient.id;
    });
    return this.findOne(id);
  }

  async update(id: number, dto: UpdatePatientDto): Promise<PatientCardDto> {
    const current = await this.getRow(id);
    const lastName = dto.lastName !== undefined ? cleanName(dto.lastName, 'Фамилия', true)! : current.lastName;
    const firstName = dto.firstName !== undefined ? cleanName(dto.firstName, 'Имя', true)! : current.firstName;
    const middleName = dto.middleName !== undefined ? cleanName(dto.middleName, 'Отчество', false) : current.middleName;
    const birthDate = dto.birthDate !== undefined ? parseBirthDate(dto.birthDate) : current.birthDate;
    await this.assertNoDuplicate(lastName, firstName, middleName, birthDate, id);

    await db.orm.public.Patient.where({ id }).update({ lastName, firstName, middleName, birthDate });
    return this.findOne(id);
  }

  /**
   * Удаляет пациента вместе с курсами, записями и историей процедур.
   * Нельзя, пока у пациента идёт процедура или он записан на аппарат «в процессе».
   */
  async remove(id: number) {
    await this.getRow(id);
    const [sessions, appointments] = await Promise.all([
      db.orm.public.Session.where({ patientId: id }).all(),
      db.orm.public.Appointment.where({ patientId: id }).all(),
    ]);
    if (this.isBusy(sessions, appointments)) {
      throw new ConflictException(
        'Нельзя удалить пациента: у него сейчас идёт процедура или аппарат ещё не освобождён. Дождитесь завершения.',
      );
    }
    const removed = await db.transaction(async (tx) => {
      const s = await tx.orm.public.Session.where({ patientId: id }).deleteAndCount();
      const a = await tx.orm.public.Appointment.where({ patientId: id }).deleteAndCount();
      const c = await tx.orm.public.Course.where({ patientId: id }).deleteAndCount();
      await tx.orm.public.Patient.where({ id }).delete();
      return { sessions: s, appointments: a, courses: c };
    });
    return { deleted: true as const, removed };
  }

  // ---------- курсы ----------

  async createCourse(patientId: number, dto: CreateCourseDto): Promise<PatientCardDto> {
    await this.getRow(patientId);
    const values = await this.courseValues(dto);
    const active = await db.orm.public.Course.where({ patientId, status: 'ACTIVE' }).first();
    if (active) {
      throw new ConflictException('У пациента уже есть активный курс. Завершите или прекратите его, затем назначьте новый.');
    }
    await db.orm.public.Course.create({
      patientId,
      ...values,
      completedProcedures: 0,
      status: 'ACTIVE',
      createdById: await this.currentUserId(),
    });
    return this.findOne(patientId);
  }

  async updateCourse(patientId: number, courseId: number, dto: UpdateCourseDto): Promise<PatientCardDto> {
    await this.getRow(patientId);
    const course = await db.orm.public.Course.where({ id: courseId, patientId }).first();
    if (!course) throw new NotFoundException('Курс не найден');
    if (course.status === 'CANCELED') throw new ConflictException('Прекращённый курс изменить нельзя');

    // Досрочное прекращение курса
    if (dto.status !== undefined) {
      if (dto.status !== 'CANCELED') throw new BadRequestException('Недопустимый статус курса');
      const open = await db.orm.public.Session.where({ courseId })
        .where((s) => s.status.in([...ACTIVE_STATUSES]))
        .first();
      if (open) throw new ConflictException('Нельзя прекратить курс, пока идёт процедура или аппарат занят');
      await db.orm.public.Course.where({ id: courseId }).update({ status: 'CANCELED' });
      return this.findOne(patientId);
    }

    // Изменение параметров
    const total =
      dto.totalProcedures !== undefined
        ? intInRange(dto.totalProcedures, 'Количество процедур', 1, 100)
        : course.totalProcedures;
    if (total < course.completedProcedures) {
      throw new BadRequestException(`Уже выполнено ${course.completedProcedures} процедур — задать меньше нельзя`);
    }
    const params = validateParams({
      currentMa: dto.currentMa ?? course.currentMa,
      freqMinHz: dto.freqMinHz ?? course.freqMinHz,
      freqMaxHz: dto.freqMaxHz ?? course.freqMaxHz,
      durationMin: dto.durationMin ?? course.durationMin,
    });
    // Пределы тока и таймера из «Настройки → Устройства»
    await assertWithinLimits(params.currentMa, params.durationMin);
    const name = dto.name !== undefined ? (cleanName(dto.name, 'Название курса', true) as string) : course.name;

    await db.orm.public.Course.where({ id: courseId }).update({
      name,
      totalProcedures: total,
      ...params,
      status: total === course.completedProcedures ? 'COMPLETED' : 'ACTIVE',
    });
    return this.findOne(patientId);
  }

  // ---------- вспомогательное ----------

  private async getRow(id: number): Promise<PatientRow> {
    const p = await db.orm.public.Patient.where({ id }).first();
    if (!p) throw new NotFoundException(`Пациент #${id} не найден`);
    return p;
  }

  private isBusy(
    sessions: { status: string }[],
    appointments: { status: string }[],
  ): boolean {
    return (
      sessions.some((s) => (ACTIVE_STATUSES as readonly string[]).includes(s.status)) ||
      appointments.some((a) => a.status === 'IN_PROGRESS')
    );
  }

  private async courseValues(dto: CreateCourseDto) {
    const name = dto?.name !== undefined ? (cleanName(dto.name, 'Название курса', true) as string) : DEFAULTS.name;
    const total = intInRange(dto?.totalProcedures, 'Количество процедур', 1, 100);
    const params = validateParams({
      currentMa: dto.currentMa ?? DEFAULTS.currentMa,
      freqMinHz: dto.freqMinHz ?? DEFAULTS.freqMinHz,
      freqMaxHz: dto.freqMaxHz ?? DEFAULTS.freqMaxHz,
      durationMin: dto.durationMin ?? DEFAULTS.durationMin,
    });
    // Прибор умеет ставить время только 10, 15, 20, 25 или 30 минут
    if (![10, 15, 20, 25, 30].includes(params.durationMin)) {
      throw new BadRequestException('Время процедуры на приборе — 10, 15, 20, 25 или 30 минут');
    }
    // Пределы тока и таймера из «Настройки → Устройства»
    await assertWithinLimits(params.currentMa, params.durationMin);
    return { name, totalProcedures: total, ...params };
  }

  private async assertNoDuplicate(
    lastName: string,
    firstName: string,
    middleName: string | null,
    birthDate: Date,
    exceptId?: number,
  ) {
    const same = await db.orm.public.Patient.where((p) => p.birthDate.eq(birthDate)).all();
    const key = (s: string | null) => (s ?? '').toLowerCase();
    const dup = same.find(
      (p) =>
        p.id !== exceptId &&
        key(p.lastName) === key(lastName) &&
        key(p.firstName) === key(firstName) &&
        key(p.middleName) === key(middleName),
    );
    if (dup) throw new ConflictException('Пациент с такими ФИО и датой рождения уже есть в списке');
  }

  /** Пока нет авторизации, «автором» записей считается первый врач. Когда появятся учётные записи — заменить. */
  private async currentUserId(): Promise<number | null> {
    const u = await db.orm.public.User.orderBy((x) => x.id.asc()).first();
    return u?.id ?? null;
  }
}
