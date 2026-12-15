# ElectroCare

Desktop-приложение для врачей: управление процедурами электрофореза.
Сейчас это демонстрационная версия (без реального подключения аппаратов).

**Стек:** React + TypeScript + Electron (frontend), NestJS + Prisma (backend), PostgreSQL (база).

## Что где лежит

| Папка | Что внутри |
|---|---|
| `frontend/` | Интерфейс (React) и оболочка Electron |
| `frontend/src/pages/` | 5 страниц: Dashboard, Patients, Schedule, Devices, Settings |
| `frontend/src/components/layout/` | Боковое меню и верхняя панель (общие для всех страниц) |
| `frontend/src/types/` | Общие типы (статусы процедур, пациент, устройство) |
| `frontend/src/services/` | Запросы к backend и слой работы с аппаратами (симулятор) |
| `backend/` | Сервер NestJS: модули patients, devices, schedule, courses, sessions, users, notifications |
| `backend/prisma/` | Схема базы данных (Prisma) |
| `docker-compose.yml` | Запуск PostgreSQL одной командой |

## Первый запуск

1. Установить **Node.js (LTS)**, **Git**, **Docker Desktop**.
2. В корне проекта: `npm run install:all`
3. Запустить базу: `docker compose up -d`
4. Скопировать `backend/.env.example` в `backend/.env`
5. Запустить интерфейс как приложение: `npm run dev:app`
6. (в другом терминале) Запустить сервер: `npm run dev:api`

Сервер работает на `http://localhost:3000/api`, например `/api/patients`.

## Как мы работаем вдвоём

Подробно — в [docs/GIT-GUIDE.md](docs/GIT-GUIDE.md). Коротко:

- В `main` напрямую не пишем. У каждой задачи своя ветка: `feature/patients-page`, `feature/devices-page`, `feature/db-schema`.
- Каждый работает **только в своих папках** (например, `frontend/src/pages/Patients/`), тогда конфликтов почти не будет.
- Общие файлы (`App.tsx`, `Layout`, `types`, `styles`) без договорённости не меняем.
- Готовую ветку вливаем в `main` через Pull Request на GitHub.
