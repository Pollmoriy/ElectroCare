import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { db } from '../../prisma/db.js';

export interface RoomInfoDto {
  id: number;
  name: string;
  devicesCount: number;
  appointmentsCount: number;
}

const MAX_NAME = 30;

/** Управление кабинетами: добавить, переименовать, удалить (если с ним ничего не связано). */
@Injectable()
export class RoomsService {
  async list(): Promise<RoomInfoDto[]> {
    const [rooms, devices, appointments] = await Promise.all([
      db.orm.public.Room.all(),
      db.orm.public.Device.all(),
      db.orm.public.Appointment.all(),
    ]);
    return rooms
      .map((r) => ({
        id: r.id,
        name: r.name,
        devicesCount: devices.filter((d) => d.roomId === r.id).length,
        appointmentsCount: appointments.filter((a) => a.roomId === r.id).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true })); // «Каб. 2» раньше «Каб. 10»
  }

  async create(name: unknown): Promise<RoomInfoDto> {
    const clean = await this.cleanName(name);
    const created = await db.orm.public.Room.create({ name: clean });
    return this.one(created.id);
  }

  async rename(id: number, name: unknown): Promise<RoomInfoDto> {
    await this.getRow(id);
    const clean = await this.cleanName(name, id);
    await db.orm.public.Room.where({ id }).update({ name: clean });
    return this.one(id);
  }

  async remove(id: number): Promise<{ deleted: true }> {
    await this.getRow(id);
    const info = await this.one(id);
    if (info.devicesCount > 0) {
      throw new ConflictException(
        `В кабинете «${info.name}» привязано аппаратов: ${info.devicesCount}. Сначала перенесите их в другой кабинет на странице «Устройства».`,
      );
    }
    if (info.appointmentsCount > 0) {
      throw new ConflictException(
        `С кабинетом «${info.name}» связаны записи в расписании (${info.appointmentsCount}), поэтому удалить его нельзя. Его можно переименовать.`,
      );
    }
    await db.orm.public.Room.where({ id }).delete();
    return { deleted: true };
  }

  // ---------- помощники ----------

  private async getRow(id: number) {
    const r = await db.orm.public.Room.where({ id }).first();
    if (!r) throw new NotFoundException('Кабинет не найден');
    return r;
  }

  private async one(id: number): Promise<RoomInfoDto> {
    const found = (await this.list()).find((r) => r.id === id);
    if (!found) throw new NotFoundException('Кабинет не найден');
    return found;
  }

  /** Название: без лишних пробелов, не пустое, не длиннее 30 символов, без повторов (регистр не важен). */
  private async cleanName(name: unknown, exceptId?: number): Promise<string> {
    if (typeof name !== 'string') throw new BadRequestException('Укажите название кабинета');
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean) throw new BadRequestException('Укажите название кабинета');
    if (clean.length > MAX_NAME) throw new BadRequestException(`Название — не длиннее ${MAX_NAME} символов`);
    const same = (await db.orm.public.Room.all()).find(
      (r) => r.id !== exceptId && r.name.toLowerCase() === clean.toLowerCase(),
    );
    if (same) throw new ConflictException(`Кабинет «${same.name}» уже есть`);
    return clean;
  }
}
