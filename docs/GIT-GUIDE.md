# Git: простая шпаргалка

## Один раз

```bash
git clone https://github.com/Pollmoriy/ElectroCare.git
cd ElectroCare
npm run install:all
```

## Каждая новая задача

```bash
git checkout main
git pull                              # забрать свежее
git checkout -b feature/patients-page # своя ветка
```

## Во время работы (делайте часто)

```bash
git add .
git commit -m "patients: таблица пациентов"
git push -u origin feature/patients-page   # первый раз
git push                                   # дальше
```

## Когда задача готова

1. На GitHub нажать **Compare & pull request** → создать Pull Request в `main`.
2. Второй человек смотрит и нажимает **Merge**.
3. Все локально делают: `git checkout main && git pull`.

## Если в main появилось что-то новое, а вы ещё в своей ветке

```bash
git checkout main
git pull
git checkout feature/patients-page
git merge main
```

## Кто за что отвечает

| Что | Кто |
|---|---|
| `backend/prisma/` (схема БД, миграции) | разработчик БД |
| `frontend/src/pages/<Страница>/` | тот, кто взял страницу |
| `frontend/src/components/layout/`, `types/`, `styles/`, `App.tsx` | меняем только по договорённости |

## Названия веток

- `feature/dashboard-page`, `feature/patients-page`, `feature/schedule-page`,
  `feature/devices-page`, `feature/settings-page`
- `feature/db-schema`, `feature/api-patients` и т.д.
