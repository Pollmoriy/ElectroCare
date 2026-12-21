import 'dotenv/config';
import { BadRequestException } from '@nestjs/common';
import pg from 'pg';

// Пределы значений тока и таймера, которые разрешено передавать на аппарат,
// и другие «служебные» настройки приложения.
//
// Хранятся в PostgreSQL, в маленькой таблице «ключ — значение» "AppSetting".
// Таблица создаётся автоматически при первом обращении, поэтому ничего вручную
// в схеме Prisma менять и миграции запускать не нужно.

/** Жёсткие границы аппарата: выше или ниже врач задать пределы не может. Время у прибора — от 10 до 30 минут, ток — до 50 мА. */
export const HARD = { minCurrentMa: 0.02, maxCurrentMa: 50, minDurationMin: 10, maxDurationMin: 30 } as const;

export interface Limits {
  minCurrentMa: number;
  maxCurrentMa: number;
  minDurationMin: number;
  maxDurationMin: number;
}

export const DEFAULT_LIMITS: Limits = { minCurrentMa: 0.02, maxCurrentMa: 50, minDurationMin: 10, maxDurationMin: 30 };

let pool: pg.Pool | null = null;
let ready: Promise<unknown> | null = null;

function ensureTable(): Promise<unknown> {
  pool ??= new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 3 });
  ready ??= pool
    .query(
      `CREATE TABLE IF NOT EXISTS "AppSetting" (
         "key" text PRIMARY KEY,
         "value" text NOT NULL,
         "updatedAt" timestamptz NOT NULL DEFAULT now()
       )`,
    )
    .catch((e: unknown) => {
      ready = null; // не удалось — в следующий раз попробуем снова
      throw e;
    });
  return ready;
}

export async function getSetting(key: string): Promise<string | null> {
  await ensureTable();
  const res = await pool!.query<{ value: string }>('SELECT "value" FROM "AppSetting" WHERE "key" = $1', [key]);
  return res.rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await ensureTable();
  await pool!.query(
    `INSERT INTO "AppSetting" ("key", "value") VALUES ($1, $2)
     ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = now()`,
    [key, value],
  );
}

/** Все настройки, ключ которых начинается с prefix (ключ → значение). */
export async function getSettingsByPrefix(prefix: string): Promise<Map<string, string>> {
  await ensureTable();
  const res = await pool!.query<{ key: string; value: string }>('SELECT "key", "value" FROM "AppSetting" WHERE "key" LIKE $1', [`${prefix}%`]);
  return new Map(res.rows.map((r) => [r.key, r.value]));
}

/** Проверка пределов; возвращает аккуратные числа или кидает понятную ошибку. */
export function checkLimits(l: Limits): Limits {
  const { minCurrentMa, maxCurrentMa, minDurationMin, maxDurationMin } = l;
  const nums = [minCurrentMa, maxCurrentMa, minDurationMin, maxDurationMin];
  if (nums.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
    throw new BadRequestException('Заполните все четыре значения числами');
  }
  if (minCurrentMa < HARD.minCurrentMa || maxCurrentMa > HARD.maxCurrentMa) {
    throw new BadRequestException(`Ток можно ограничить только в пределах от ${HARD.minCurrentMa} до ${HARD.maxCurrentMa} мА`);
  }
  if (minCurrentMa >= maxCurrentMa) throw new BadRequestException('Минимальный ток должен быть меньше максимального');
  if (!Number.isInteger(minDurationMin) || !Number.isInteger(maxDurationMin)) {
    throw new BadRequestException('Время задаётся целым числом минут');
  }
  if (minDurationMin < HARD.minDurationMin || maxDurationMin > HARD.maxDurationMin) {
    throw new BadRequestException(`Время можно ограничить только в пределах от ${HARD.minDurationMin} до ${HARD.maxDurationMin} минут`);
  }
  if (minDurationMin > maxDurationMin) throw new BadRequestException('Минимальное время не может быть больше максимального');
  return {
    minCurrentMa: Math.round(minCurrentMa * 10) / 10,
    maxCurrentMa: Math.round(maxCurrentMa * 10) / 10,
    minDurationMin,
    maxDurationMin,
  };
}

/**
 * Пределы значений для аппарата. Они ЗАФИКСИРОВАНЫ по характеристикам прибора (ток 0,02–50 мА, время 10–30 минут
 * и режим «по часам врача») и врачом не меняются. Раньше значения можно было сохранять — старые записи игнорируются.
 */
export async function getLimits(): Promise<Limits> {
  return { ...DEFAULT_LIMITS };
}

/** Прежний способ: пределы из базы (больше не используется). */
export async function getSavedLimits(): Promise<Limits> {
  const raw = await getSetting('limits');
  if (!raw) return { ...DEFAULT_LIMITS };
  try {
    // старые сохранённые значения подтягиваем к границам прибора (время 10–30 мин)
    const l = { ...DEFAULT_LIMITS, ...(JSON.parse(raw) as Partial<Limits>) };
    return {
      minCurrentMa: Math.max(HARD.minCurrentMa, l.minCurrentMa),
      maxCurrentMa: Math.min(HARD.maxCurrentMa, l.maxCurrentMa),
      minDurationMin: Math.max(HARD.minDurationMin, l.minDurationMin),
      maxDurationMin: Math.min(HARD.maxDurationMin, l.maxDurationMin),
    };
  } catch {
    return { ...DEFAULT_LIMITS };
  }
}

export async function saveLimits(l: Limits): Promise<Limits> {
  const clean = checkLimits(l);
  await setSetting('limits', JSON.stringify(clean));
  return clean;
}

const fmt = (n: number) => String(n).replace('.', ',');

/**
 * Единая проверка «можно ли передать эти значения на аппарат».
 * Вызывается при запуске процедуры и при назначении курса.
 */
export async function assertWithinLimits(currentMa: number, durationMin: number): Promise<void> {
  const l = await getLimits();
  if (currentMa < l.minCurrentMa || currentMa > l.maxCurrentMa) {
    throw new BadRequestException(
      `Ток ${fmt(currentMa)} мА вне допустимых пределов (${fmt(l.minCurrentMa)}–${fmt(l.maxCurrentMa)} мА). Пределы меняются в «Настройки → Устройства».`,
    );
  }
  if (durationMin < l.minDurationMin || durationMin > l.maxDurationMin) {
    throw new BadRequestException(
      `Время ${fmt(durationMin)} мин вне допустимых пределов (${l.minDurationMin}–${l.maxDurationMin} мин). Пределы меняются в «Настройки → Устройства».`,
    );
  }
}
