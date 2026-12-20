# Урок 05. Модули и архитектура

[← К оглавлению курса](../README.md) · [Предыдущий урок](04-async-and-errors.md) · [Следующий урок →](06-hono-basics.md)

## Цель

Понять, как файлы проекта связаны между собой, почему HTTP-код отделён от
доменной логики и хранилища, зачем нужна фабрика `createApp` и как
зависеть от интерфейса, а не от конкретного класса. После урока вы
сможете добавить новое хранилище или подменить его в тесте, не переписывая
маршруты.

## Где тема применяется в проекте

```text
src/domain/task.ts ──► типы и валидация
        ▲
        │
src/store.ts ──► TaskStore (память)
        ▲
        │
src/app.ts ──► Hono-маршруты, зависит от store
        ▲
        ├── src/server.ts ──► Bun.serve
        └── src/worker.ts ──► default export для workerd

scripts/build.ts ──► собирает src/worker.ts в workerd/worker.js
```

Важные файлы:

- [`src/domain/task.ts`](../src/domain/task.ts) — не импортирует Hono, Bun
  или файловую систему;
- [`src/store.ts`](../src/store.ts) — импортирует типы предметной области;
- [`src/app.ts`](../src/app.ts) — импортирует Hono, доменные функции и
  `TaskStore`;
- [`src/server.ts`](../src/server.ts) и
  [`src/worker.ts`](../src/worker.ts) — только точки входа;
- [`scripts/build.ts`](../scripts/build.ts) — сборка.

## Теория

### Модули

В `package.json` указано `"type": "module"`, поэтому проект использует
ES-модули:

```ts
import { isTaskStatus, validateTaskInput } from './domain/task';
import { TaskStore } from './store';
```

Каждый файл — отдельный модуль. Всё, что помечено `export`, доступно
другим файлам. Всё остальное остаётся приватным.

В проекте используются именованные экспорты. Например:

```ts
export function createApp(store = new TaskStore()) {
  // ...
}
```

Отдельного `src/index.ts` в проекте нет — это не библиотека, а исполняемое
приложение. Есть только две точки входа: `server.ts` и `worker.ts`.

В TypeScript-файлах импорты записываются без `.ts`:

```ts
import { Task } from './domain/task';
```

Разрешение имён обеспечивает `moduleResolution: "Bundler"` и Bun.

### Зачем делить код на слои

Если поместить всё в один файл, станет трудно:

- тестировать валидацию без запуска Hono;
- заменить память на базу данных;
- запускать один и тот же код в Bun и workerd;
- найти, где именно происходит ошибка.

Слои проекта:

| Слой | Файл | Задача | Чего не должен знать |
|---|---|---|---|
| Доменный | `src/domain/task.ts` | типы, статусы, правила полей | Hono, HTTP-статусы, Bun |
| Хранилище | `src/store.ts` | сохранение и поиск задач | Hono, формат ответа |
| HTTP | `src/app.ts` | маршруты, запросы, ответы | конкретный рантайм |
| Адаптер Bun | `src/server.ts` | `Bun.serve`, порт | бизнес-правила |
| Адаптер workerd | `src/worker.ts` | `export default app` | бизнес-правила |
| Сборка | `scripts/build.ts` | сборка Worker | маршруты |

Такое разделение называют **boundaries** — границами ответственности.
Чем меньше слой знает о соседнем, тем проще его заменить.

### Направление зависимостей

Доменный слой не должен импортировать HTTP-код. Если `task.ts` начнёт
импортировать `createApp`, появится цикл:

```text
app.ts ──► task.ts ──► app.ts
```

Поэтому зависимости направлены внутрь:

```text
HTTP ──► домен
HTTP ──► хранилище ──► домен
рантайм ──► HTTP
```

### Фабрика `createApp`

Посмотрите на начало [`src/app.ts`](../src/app.ts):

```ts
export function createApp(store = new TaskStore()) {
  const app = new Hono();
  // ...
  return app;
}
```

Почему не создать `const app = new Hono()` на верхнем уровне модуля?

Потому что тогда все тесты делили бы одно хранилище. Задача, созданная в
одном тесте, влияла бы на другой. Фабрика создаёт новый экземпляр
приложения и новый `TaskStore` при каждом вызове:

```ts
const firstApp = createApp();
const secondApp = createApp();
```

Хранилища у них независимые. В [`test/app.test.ts`](../test/app.test.ts)
поэтому почти каждый тест начинается с `createApp()`.

Вторая причина — возможность подставить своё хранилище:

```ts
const store = new TaskStore([
  {
    id: 'demo',
    title: 'Демонстрационная задача',
    status: 'planned',
    dueDate: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]);

const app = createApp(store);
```

Такой приём называется **внедрение зависимости** (dependency injection).
Сейчас оно сделано через параметр функции, без библиотек и фреймворков.

### Зависимость от интерфейса

Сейчас `createApp` принимает `TaskStore` как конкретный класс. Это
работает, но приложение знает слишком много о хранилище. Если завтра
появится `D1TaskStore` или `TestStore`, придётся менять типы или
наследоваться.

Можно описать контракт:

```ts
export interface TaskRepository {
  list(status?: TaskStatus): Task[];
  get(id: string): Task | undefined;
  create(input: TaskInput): Task;
  updateStatus(id: string, status: TaskStatus): Task | undefined;
}
```

Тогда `TaskStore` реализует интерфейс, а `createApp` зависит от
`TaskRepository`. В TypeScript структурная типизация: классу не нужно
писать `implements`, если методы совпадают, но лучше указать явно —
тогда компилятор проверит контракт сразу.

Это задание урока: **в текущем проекте интерфейса ещё нет**, файл
`src/domain/taskRepository.ts` отсутствует. Вы создадите его сами.

## Запуск и проверка

```bash
bunx tsc --noEmit
bun test
bun run dev
```

Запустите сервер и проверьте, что API по-прежнему отвечает:

```bash
curl http://localhost:3000/api/tasks
```

## Задание

### Шаг 1. Создайте контракт хранилища

Создайте новый файл `src/domain/taskRepository.ts`:

```ts
import type { Task, TaskInput, TaskStatus } from './task';

export interface TaskRepository {
  list(status?: TaskStatus): Task[];
  get(id: string): Task | undefined;
  create(input: TaskInput): Task;
  updateStatus(id: string, status: TaskStatus): Task | undefined;
}
```

`import type` означает, что импортируются только типы; во время
выполнения эта строка исчезнет.

### Шаг 2. Подключите интерфейс к `TaskStore`

В [`src/store.ts`](../src/store.ts):

```ts
import type { TaskRepository } from './domain/taskRepository';
import { Task, TaskInput, TaskStatus } from './domain/task';

export class TaskStore implements TaskRepository {
  // ...
}
```

Не меняйте реализацию методов. Компилятор сам проверит, что сигнатуры
совпадают.

### Шаг 3. Замените тип параметра `createApp`

В [`src/app.ts`](../src/app.ts):

```ts
import type { TaskRepository } from './domain/taskRepository';
import { TaskStore } from './store';

export function createApp(store: TaskRepository = new TaskStore()) {
  // ...
}
```

### Шаг 4. Проверьте

```bash
bunx tsc --noEmit
bun test
```

Все тесты должны остаться зелёными. Теперь маршруты зависят от
интерфейса, а не от конкретного класса.

## Типичные ошибки

- **Создавать приложение один раз на уровне модуля.** Тесты начнут
  влиять друг на друга.
- **Импортировать Hono в доменный файл.** Домен перестанет быть
  независимым от HTTP.
- **Забыть метод в интерфейсе.** Реализация не будет соответствовать
  контракту.
- **Сделать интерфейс «на будущее» без методов, которые реально нужны.**
  Контракт должен описывать текущую ответственность.
- **Писать `as` вместо приведения типа хранилища.** Используйте параметр
  функции и явный интерфейс.
- **Импортировать один файл из другого по кругу.** Проверяйте направление
  зависимостей.

## Что дальше

Теперь, когда границы слоёв понятны, перейдём к Hono: как устроены
маршруты, что такое `Context`, как читать query, path и body и как
возвращать ответы с разными статусами.

[Урок 06. Основы Hono →](06-hono-basics.md)
