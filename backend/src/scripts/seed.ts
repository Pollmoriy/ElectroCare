// Демо-данные для разработки (как на макетах): кабинеты, пациенты, курсы, записи, аппараты.
// Запуск: npm run seed --prefix backend   (выполняется только если база пустая)
import { db } from '../../prisma/db.js';

const today = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const daysAgo = (n: number, h: number, m: number) => {
  const d = today(h, m);
  d.setDate(d.getDate() - n);
  return d;
};

if (await db.orm.public.Device.first()) {
  console.log('В базе уже есть устройства — сид пропущен.');
  await db.close();
  process.exit(0);
}

const doctor = await db.orm.public.User.create({ login: 'ivanova', fullName: 'Иванова А. В.' });

const rooms = [];
for (const name of ['Каб. 1', 'Каб. 2', 'Каб. 3']) rooms.push(await db.orm.public.Room.create({ name }));

const people = [
  { lastName: 'Иванов', firstName: 'Иван', middleName: 'Иванович', birth: '1985-05-12', done: 5, total: 10, ma: 5, min: 15 },
  { lastName: 'Петрова', firstName: 'Анна', middleName: 'Сергеевна', birth: '1990-08-21', done: 3, total: 8, ma: 5, min: 15 },
  { lastName: 'Смирнов', firstName: 'Дмитрий', middleName: 'Викторович', birth: '1978-11-03', done: 1, total: 12, ma: 4, min: 12 },
  { lastName: 'Кузнецова', firstName: 'Мария', middleName: 'Петровна', birth: '1992-02-17', done: 0, total: 10, ma: 5, min: 15 },
];

const devices = [];
for (const [i, room] of [rooms[0], rooms[0], rooms[1], rooms[1], rooms[2]].entries()) {
  devices.push(
    await db.orm.public.Device.create({
      name: `Электрофорез №${i + 1}`,
      code: `ЭФ-00${i + 1}`,
      roomId: room.id,
      connectionStatus: i < 3 ? 'CONNECTED' : 'DISCONNECTED',
    }),
  );
}

for (const [i, p] of people.entries()) {
  const patient = await db.orm.public.Patient.create({
    lastName: p.lastName,
    firstName: p.firstName,
    middleName: p.middleName,
    birthDate: new Date(p.birth),
    createdById: doctor.id,
  });
  const course = await db.orm.public.Course.create({
    patientId: patient.id,
    totalProcedures: p.total,
    completedProcedures: p.done,
    currentMa: p.ma,
    freqMinHz: 15,
    freqMaxHz: 30,
    durationMin: p.min,
    createdById: doctor.id,
  });
  // Запись на сегодня: 09:00, 09:30, 10:00, 10:30 — к первым трём привязаны аппараты
  const appt = await db.orm.public.Appointment.create({
    patientId: patient.id,
    courseId: course.id,
    roomId: i < 2 ? rooms[0].id : rooms[1].id,
    deviceId: i < 3 ? devices[i].id : null,
    startsAt: today(9, i * 30),
    durationMin: p.min,
    procedureNumber: p.done + 1,
    createdById: doctor.id,
  });
  // История: предыдущая процедура пациента на «его» аппарате
  if (i < 2) {
    await db.orm.public.Session.create({
      appointmentId: appt.id,
      patientId: patient.id,
      courseId: course.id,
      deviceId: devices[i].id,
      status: 'COMPLETED',
      currentMa: p.ma,
      freqMinHz: 15,
      freqMaxHz: 30,
      durationSec: p.min * 60,
      elapsedSec: p.min * 60,
      startedAt: daysAgo(1, 9, 0),
      endedAt: daysAgo(1, 9, p.min),
      confirmedAt: daysAgo(1, 9, p.min + 1),
    });
  }
}
console.log('Демо-данные добавлены.');
await db.close();
