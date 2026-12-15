// Тестовые данные для ElectroCare (демо-версия).
// Запуск: npm run db:seed
// ВНИМАНИЕ: перед заполнением ВСЕ таблицы очищаются. Запускать можно сколько угодно раз.
import 'dotenv/config';
import pg from 'pg';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Нельзя запускать seed в production');
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

// Вставить строку и получить её id
// В этих таблицах есть поле updatedAt — его заполняем сами
const WITH_UPDATED_AT = ['Patient', 'Course', 'Device', 'Appointment', 'Session'];

async function insert(table, data) {
  if (WITH_UPDATED_AT.includes(table)) data = { ...data, updatedAt: new Date() };
  const keys = Object.keys(data);
  const cols = keys.map((k) => `"${k}"`).join(', ');
  const params = keys.map((_, i) => `$${i + 1}`).join(', ');
  const res = await client.query(
    `INSERT INTO "${table}" (${cols}) VALUES (${params}) RETURNING id`,
    keys.map((k) => data[k]),
  );
  return res.rows[0].id;
}

// Сегодня в нужное время (часы, минуты), со сдвигом в днях
function at(hours, minutes, daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

try {
  await client.query('BEGIN');

  // 0. Очистка
  await client.query(
    `TRUNCATE "Notification", "Session", "Appointment", "Course", "Patient",
              "Device", "Room", "UserSettings", "User" RESTART IDENTITY CASCADE`,
  );

  // 1. Врач и его настройки
  const doctorId = await insert('User', {
    login: 'ivanova',
    fullName: 'Иванова А. В.',
    position: 'Врач',
  });
  await insert('UserSettings', { userId: doctorId });

  // 2. Кабинеты
  const room1 = await insert('Room', { name: 'Каб. 1' });
  const room2 = await insert('Room', { name: 'Каб. 2' });
  const room3 = await insert('Room', { name: 'Каб. 3' });

  // 3. Аппараты
  const dev = {};
  const devices = [
    ['ЭФ-001', 'Электрофорез №1', room1, 'CONNECTED'],
    ['ЭФ-002', 'Электрофорез №2', room1, 'CONNECTED'],
    ['ЭФ-003', 'Электрофорез №3', room2, 'DISCONNECTED'],
    ['ЭФ-004', 'Электрофорез №4', room2, 'DISCONNECTED'],
    ['ЭФ-005', 'Электрофорез №5', room3, 'DISCONNECTED'],
  ];
  for (const [code, name, roomId, connectionStatus] of devices) {
    dev[code] = await insert('Device', { code, name, roomId, connectionStatus, isSimulated: true });
  }

  // 4. Пациенты и их курсы (done = сколько процедур уже подтверждено врачом)
  const patientsData = [
    { key: 'ivanov', last: 'Иванов', first: 'Иван', mid: 'Иванович', birth: '1985-05-12',
      total: 10, done: 6, status: 'ACTIVE', ma: 5, min: 15, device: 'ЭФ-001', room: room1 },
    { key: 'petrova', last: 'Петрова', first: 'Анна', mid: 'Сергеевна', birth: '1990-08-21',
      total: 8, done: 4, status: 'ACTIVE', ma: 5, min: 15, device: 'ЭФ-002', room: room1 },
    { key: 'smirnov', last: 'Смирнов', first: 'Дмитрий', mid: 'Викторович', birth: '1978-11-03',
      total: 12, done: 2, status: 'ACTIVE', ma: 4, min: 12, device: 'ЭФ-003', room: room2 },
    { key: 'kuznetsova', last: 'Кузнецова', first: 'Мария', mid: 'Петровна', birth: '1992-02-17',
      total: 12, done: 12, status: 'COMPLETED', ma: 5, min: 15, device: 'ЭФ-004', room: room2 },
    { key: 'sokolov', last: 'Соколов', first: 'Алексей', mid: 'Игоревич', birth: '1983-09-30',
      total: 6, done: 0, status: 'ACTIVE', ma: 5, min: 10, device: 'ЭФ-004', room: room2 },
  ];

  const p = {}; // ключ → { patientId, courseId, ... }
  for (const d of patientsData) {
    const patientId = await insert('Patient', {
      lastName: d.last, firstName: d.first, middleName: d.mid,
      birthDate: new Date(d.birth), createdById: doctorId,
    });
    const courseId = await insert('Course', {
      patientId, name: 'Электрофорез', totalProcedures: d.total,
      completedProcedures: d.done, status: d.status,
      currentMa: d.ma, freqMinHz: 15, freqMaxHz: 30, durationMin: d.min,
      createdById: doctorId,
    });
    p[d.key] = { ...d, patientId, courseId };

    // История: уже проведённые процедуры (по одной в день, в прошлом)
    for (let n = 1; n <= d.done; n++) {
      const daysAgo = d.done - n + 1;
      const start = at(9, 0, daysAgo);
      const end = new Date(start.getTime() + d.min * 60000);
      const appointmentId = await insert('Appointment', {
        patientId, courseId, roomId: d.room, deviceId: dev[d.device],
        startsAt: start, durationMin: d.min, procedureNumber: n,
        status: 'COMPLETED', createdById: doctorId,
      });
      await insert('Session', {
        appointmentId, patientId, courseId, deviceId: dev[d.device],
        status: 'COMPLETED', currentMa: d.ma, freqMinHz: 15, freqMaxHz: 30,
        durationSec: d.min * 60, elapsedSec: d.min * 60,
        startedAt: start, endedAt: end, confirmedAt: end,
        startedById: doctorId, confirmedById: doctorId,
      });
    }
  }

  // 5. Сегодняшнее расписание
  const todays = [
    { key: 'ivanov', h: 9, m: 0, status: 'IN_PROGRESS' },
    { key: 'petrova', h: 9, m: 30, status: 'IN_PROGRESS' },
    { key: 'smirnov', h: 10, m: 0, status: 'SCHEDULED' },
    { key: 'sokolov', h: 10, m: 30, status: 'SCHEDULED' },
  ];
  const appt = {};
  for (const t of todays) {
    const d = p[t.key];
    appt[t.key] = await insert('Appointment', {
      patientId: d.patientId, courseId: d.courseId, roomId: d.room,
      deviceId: dev[d.device], startsAt: at(t.h, t.m), durationMin: d.min,
      procedureNumber: d.done + 1, status: t.status, createdById: doctorId,
    });
  }

  // 6. Процедуры, которые идут прямо сейчас (у каждой свой таймер)
  const now = new Date();
  const running = [
    { key: 'ivanov', elapsed: 146 }, // осталось 12:34 из 15:00
    { key: 'petrova', elapsed: 405 }, // осталось 08:15
  ];
  for (const r of running) {
    const d = p[r.key];
    await insert('Session', {
      appointmentId: appt[r.key], patientId: d.patientId, courseId: d.courseId,
      deviceId: dev[d.device], status: 'RUNNING', currentMa: d.ma,
      freqMinHz: 15, freqMaxHz: 30, durationSec: d.min * 60,
      elapsedSec: r.elapsed, lastResumedAt: now,
      startedAt: new Date(now.getTime() - r.elapsed * 1000), startedById: doctorId,
    });
  }
  // Смирнов: процедура создана, но ещё не запущена («Ожидает»)
  const s = p.smirnov;
  await insert('Session', {
    appointmentId: appt.smirnov, patientId: s.patientId, courseId: s.courseId,
    deviceId: dev[s.device], status: 'WAITING', currentMa: s.ma,
    freqMinHz: 15, freqMaxHz: 30, durationSec: s.min * 60,
  });

  // 7. Уведомления
  await insert('Notification', {
    userId: doctorId, type: 'TIMER_FINISHED',
    message: 'Время процедуры истекло: Кузнецова М. В. (ЭФ-004)', isRead: false,
  });
  await insert('Notification', {
    userId: doctorId, type: 'MISSED',
    message: 'Пропущена процедура: Смирнов Д. В.', isRead: false,
  });

  await client.query('COMMIT');

  const counts = await client.query(
    `SELECT 'Patient' t, count(*) FROM "Patient" UNION ALL SELECT 'Course', count(*) FROM "Course"
     UNION ALL SELECT 'Device', count(*) FROM "Device" UNION ALL SELECT 'Appointment', count(*) FROM "Appointment"
     UNION ALL SELECT 'Session', count(*) FROM "Session"`,
  );
  console.log('Тестовые данные загружены:');
  for (const r of counts.rows) console.log(`  ${r.t}: ${r.count}`);
} catch (e) {
  await client.query('ROLLBACK');
  console.error('Ошибка seed, изменения отменены:', e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}