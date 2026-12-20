# Урок 03. Функции, массивы, generics и utility types

[← К оглавлению курса](../README.md) · [Предыдущий урок](02-objects-unions-narrowing.md) · [Следующий урок →](04-async-and-errors.md)

## Цель

Научиться описывать функции и структуры данных так, чтобы контракт был
понятен без чтения реализации. Разобраться с generics, массивами и
типами-утилитами, которые уже встречаются в проекте, и научиться
использовать `Pick`, `Omit`, `Partial`, `Record`, `keyof` и `typeof`.

## Где тема применяется в проекте

- [`src/domain/task.ts`](../src/domain/task.ts) — функции
  `isTaskStatus`, `validateTaskInput`, тип `TaskInput`.
- [`src/store.ts`](../src/store.ts) — конструктор с параметром по
  умолчанию, `list(status?: TaskStatus)`, `get`, `create`,
  `updateStatus`, `Map<string, Task>`.
- [`src/app.ts`](../src/app.ts) — `createApp(store = new TaskStore())`,
  асинхронные обработчики маршрутов.
- [`test/app.test.ts`](../test/app.test.ts) — `Promise` и `await`,
  массивы `items`.

## Теория

### Функции и их параметры

Функция описывается типами параметров и возвращаемого значения:

```ts
export function validateTaskInput(value: unknown): ValidationResult {
  // ...
}
```

Если функция ничего не возвращает, её тип возврата — `void`. Если может
не найти результат, возвращайте `T | undefined`:

```ts
get(id: string): Task | undefined {
  return this.tasks.get(id);
}
```

Параметры могут быть:

- обязательными: `create(input: TaskInput)`;
- необязательными: `list(status?: TaskStatus)`;
- со значением по умолчанию:
  `constructor(initialTasks: Task[] = seedTasks)`.

Необязательный параметр может быть `undefined`, значение по умолчанию
подставляется, если аргумент не передан.

В проекте также есть функция с параметром-фабрикой:

```ts
export function createApp(store = new TaskStore()) {
  // ...
}
```

Тип `store` здесь выводится как `TaskStore`. В уроке 05 мы заменим его на
интерфейс `TaskRepository`, чтобы приложение зависело от контракта, а не от
конкретного класса.

### Массивы

```ts
const statuses: TaskStatus[] = ['planned', 'in_progress', 'done', 'blocked'];
const tasks: Task[] = [];
const errors: string[] = [];
```

Массив — упорядоченный набор значений одного типа. В тестах вы видите
`items: unknown[]`: мы знаем, что это массив, но пока не знаем форму его
элементов.

Если включён `noUncheckedIndexedAccess`, то `items[0]` имеет тип
`unknown | undefined`. Поэтому в тесте используется:

```ts
expect(body.items[0]?.status).toBe('done');
```

Вопрос: почему не `body.items[0].status`? Потому что элемента с индексом
`0` может не быть.

### Tuples

Tuple — массив фиксированной длины с типами по позициям:

```ts
type TaskTuple = [id: string, status: TaskStatus];

const first: TaskTuple = ['task-1', 'planned'];
```

В текущем проекте tuples не используются. Но они полезны, когда функция
возвращает несколько значений с разными типами:

```ts
function splitTask(task: Task): [string, TaskStatus] {
  return [task.title, task.status];
}
```

В отличие от `(string | TaskStatus)[]`, tuple гарантирует, что на позиции
`0` именно строка, а на позиции `1` именно статус.

### Generics

Generics — это параметры типа. Они позволяют написать функцию или
структуру один раз и использовать с разными типами.

В проекте generics уже есть, просто мы их не называли:

```ts
new Map<string, Task>();
```

`Map` принимает два параметра типа: тип ключа и тип значения. Здесь ключ —
`string`, значение — `Task`.

`Promise<Response>` тоже generic: «обещание, которое вернёт `Response`».
Например, `app.request()` возвращает `Promise<Response>`, поэтому в тестах
мы пишем `await`.

Собственная generic-функция выглядит так:

```ts
function first<T>(items: T[]): T | undefined {
  return items[0];
}

const firstTitle = first(['a', 'b']);       // string | undefined
const firstTask = first<Task>(tasks);       // Task | undefined
```

`T` — placeholder для типа. Компилятор подставляет его при вызове.

### Utility types

TypeScript умеет строить новые типы из существующих.

#### `Pick`

Взять только указанные поля:

```ts
type TaskInput = Pick<Task, 'title' | 'status' | 'dueDate'>;
```

Сейчас в [`src/domain/task.ts`](../src/domain/task.ts) `TaskInput` описан
вручную и повторяет эти три поля. Его можно заменить на `Pick` — мысль
урока 03 и небольшое упражнение.

#### `Omit`

Взять все поля, кроме указанных:

```ts
type TaskDraft = Omit<Task, 'id' | 'createdAt'>;
```

#### `Partial`

Сделать все поля необязательными:

```ts
type TaskPatch = Partial<Pick<Task, 'title' | 'status' | 'dueDate'>>;
```

Такой тип пригодился бы для будущего `PATCH`, который разрешает менять
несколько полей. Сейчас в проекте меняется только статус, поэтому
`TaskPatch` не используется.

#### `Record`

Объект с заданными ключами и значениями:

```ts
const statusCount: Record<TaskStatus, number> = {
  planned: 0,
  in_progress: 0,
  done: 0,
  blocked: 0,
};
```

В проекте `Record<string, unknown>` используется в `isRecord`: это объект,
у которого ключи — строки, а значения пока неизвестны.

### `keyof` и `typeof`

`keyof` возвращает объединение имён свойств:

```ts
type TaskKey = keyof Task;
// 'id' | 'title' | 'status' | 'dueDate' | 'createdAt'
```

`typeof` в контексте типов берёт тип значения:

```ts
const statuses = ['planned', 'in_progress', 'done', 'blocked'] as const;
type Status = (typeof statuses)[number];
// 'planned' | 'in_progress' | 'done' | 'blocked'
```

В текущем проекте `STATUSES` объявлен как `TaskStatus[]`, а
`TaskStatus` — отдельный union. Мы не выводим его через `typeof`, чтобы
не усложнять чтение. Но полезно понимать, как это работает: такой приём
помогает не дублировать список значений.

## Запуск и проверка

```bash
bunx tsc --noEmit
bun test
```

Если хотите посмотреть на функции в работе:

```bash
bun run dev
```

И создать задачу через `curl`:

```bash
curl -X POST http://localhost:3000/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"title":"Проверить редуктор","status":"planned"}'
```

Обратите внимание: `status` необязателен только для валидатора; в
`TaskInput` после успешной проверки он уже гарантированно есть.

## Задание

### Шаг 1. Используйте `Pick` вместо ручного описания

В [`src/domain/task.ts`](../src/domain/task.ts) замените:

```ts
export type TaskInput = {
  title: string;
  status: TaskStatus;
  dueDate: string | null;
};
```

на:

```ts
export type TaskInput = Pick<Task, 'title' | 'status' | 'dueDate'>;
```

Убедитесь, что поведение не изменилось:

```bash
bunx tsc --noEmit
bun test
```

### Шаг 2. Потренируйтесь с generic и tuple

Создайте файл `src/playground/generics.ts`:

```ts
import { Task, TaskStatus } from '../domain/task';

type TaskTuple = [id: string, status: TaskStatus];

export function first<T>(items: T[]): T | undefined {
  return items[0];
}

export function toTuple(task: Task): TaskTuple {
  return [task.id, task.status];
}

export function demo(tasks: Task[]): void {
  const task = first(tasks);
  if (task) {
    console.log(task.title, toTuple(task));
  }
}
```

Проверьте типы и удалите временный файл. Это упражнение не меняет API; его
цель — увидеть, как компилятор выводит `T` в разных вызовах.

### Шаг 3. Проверка

```bash
bunx tsc --noEmit
bun test
bun run dev
```

Сервер должен запускаться так же, как раньше.

## Типичные ошибки

- **Путать `T[]` и `[T]`.** Первое — массив любой длины, второе — tuple
  из одного элемента.
- **Возвращать `T | undefined` и сразу обращаться к свойствам.** Нужна
  проверка.
- **Считать `Partial<T>` валидацией.** Он только снимает обязательность
  полей на уровне типов; данные из сети всё равно нужно проверять.
- **Писать собственные типы вместо `Pick`/`Omit` и забывать обновлять
  оба.** Utility types уменьшают дублирование.
- **Ожидать, что generic-функция проверяет значения.** Она лишь сохраняет
  связь между типами аргумента и результата.

## Что дальше

В следующем уроке мы разберём асинхронные функции: почему `POST` и
`PATCH` объявлены `async`, как `await` связан с `Promise` и как правильно
обрабатывать ошибки, не превращая их в `any`.

[Урок 04. Асинхронность и ошибки →](04-async-and-errors.md)
