# Урок 02. Объекты, объединения и сужение типов

[← К оглавлению курса](../README.md) · [Предыдущий урок](01-types-and-inference.md) · [Следующий урок →](03-functions-arrays-generics.md)

## Цель

Научиться описывать реальные данные через объектные типы и объединения, а
также безопасно работать со значением, тип которого неизвестен. После
урока вы должны понимать, почему `status` — это не просто `string`, что
делает `value is TaskStatus` и зачем нужен `unknown`.

## Где тема применяется в проекте

- [`src/domain/task.ts`](../src/domain/task.ts):
  - `TaskStatus`;
  - `Task`;
  - `TaskInput`;
  - `ValidationResult`;
  - `isTaskStatus`;
  - `validateTaskInput`.
- [`src/app.ts`](../src/app.ts):
  - `const status = c.req.query('status')`;
  - `let body: unknown`;
  - проверка `body` в `PATCH`.
- [`src/store.ts`](../src/store.ts):
  - `get(id: string): Task | undefined`;
  - `list(status?: TaskStatus): Task[]`.

## Теория

### `type` и `interface`

Оба инструмента описывают форму объекта. В проекте используется `type`:

```ts
export type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  createdAt: string;
};
```

`interface` обычно используют для описания объекта, который могут
расширять или реализовывать:

```ts
interface Named {
  name: string;
}

interface TaskWithName extends Named {
  id: string;
}
```

Для нашего курса важно не заучивать «что лучше», а понимать: оба способа
задают контракт. `type` удобнее для объединений и пересечений,
`interface` — для расширяемых объектов. В проекте выбран `type`, потому
что он проще для небольших структур.

### Объект с обязательными и необязательными полями

Обязательное поле:

```ts
type Task = {
  id: string;
  title: string;
};
```

Необязательное поле обозначается вопросительным знаком:

```ts
type Filter = {
  status?: TaskStatus;
};
```

Если создать такой объект без `status`, TypeScript не будет ругаться.

Отдельно есть **nullable** поле:

```ts
type Task = {
  dueDate: string | null;
};
```

Оно обязано присутствовать, но может быть `null`. В проекте `dueDate`
именно такое: задача без срока хранит `null`, а не пропускает поле.

### Объединения и литеральные типы

```ts
export type TaskStatus = 'planned' | 'in_progress' | 'done' | 'blocked';
```

Это union из четырёх конкретных строк. Переменная типа `TaskStatus`
может иметь только одно из этих значений:

```ts
let status: TaskStatus = 'planned'; // можно
status = 'flying';                  // ошибка компиляции
```

Литеральный тип полезен тем, что ловит опечатки ещё до запуска. При этом
во время выполнения в JavaScript остаётся обычная строка, поэтому
проверять данные из сети всё равно нужно.

### Discriminated union

В проекте есть результат валидации:

```ts
export type ValidationResult =
  | { ok: true; value: TaskInput }
  | { ok: false; errors: string[] };
```

Поле `ok` — дискриминант. Если оно `true`, компилятор уверен, что есть
`value`. Если `false` — есть `errors`.

```ts
const result = validateTaskInput(body);

if (!result.ok) {
  return c.json({ error: 'Validation failed', details: result.errors }, 400);
}

// Здесь TypeScript знает, что result.value существует.
return c.json(store.create(result.value), 201);
```

Это лучше, чем объект с необязательными полями `value?` и `errors?`: в
таком объекте компилятор не знает, какая ветка заполнена.

### `null`, `undefined` и optional

В проекте встречаются оба отсутствия значения:

```ts
const task = store.get(id);         // Task | undefined
const dueDate: string | null = null; // отсутствие срока у задачи
```

`undefined` обычно означает «значение не найдено» или «параметр не
передан». `null` здесь — осознанное значение поля: у задачи нет срока.

При включённом `strict` компилятор не даст обратиться к `task.title`, если
`task` может быть `undefined`:

```ts
const task = store.get(id);
if (!task) {
  return c.json({ error: 'Task not found' }, 404);
}

return c.json(task); // task здесь уже Task
```

Проверка `if (!task)` сузила тип. Это и есть **narrowing**.

### Type guards

Обычная проверка внутри `if` сужает тип:

```ts
if (typeof status === 'string') {
  // status: string
}
```

Своя функция может сообщить компилятору больше. В проекте:

```ts
export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && STATUSES.includes(value as TaskStatus);
}
```

`value is TaskStatus` — это type predicate. После вызова:

```ts
const status = c.req.query('status');

if (status !== undefined && !isTaskStatus(status)) {
  return c.json({ error: 'Unknown status' }, 400);
}

const items = store.list(status); // status: TaskStatus | undefined
```

Компилятор понимает, что в успешной ветке `status` — допустимый статус
или `undefined`.

### `unknown` и `any`

Тело запроса приходит из сети. В проекте оно объявлено так:

```ts
let body: unknown;
body = await c.req.json();
```

`unknown` говорит: «мы не знаем, что это». Прямо обратиться к
`body.title` нельзя — сначала нужно проверить.

`any` отключает проверку полностью:

```ts
let body: any;
body = await c.req.json();
body.title.toUpperCase(); // компилятор не возражает, но это может упасть
```

В учебном проекте `any` нет. Если вы встретите его в чужом коде, спросите
себя: «Что здесь может прийти и почему мы не хотим это описать?»

### Проверка объекта и `as`

В [`src/domain/task.ts`](../src/domain/task.ts):

```ts
function isRecord(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
```

После `if (!isRecord(value)) return` код обращается к `value.title`.
Функция проверяет, что значение является объектом, а не массивом и не
`null`.

В `PATCH /api/tasks/:id/status` есть ещё один пример:

```ts
const status =
  typeof body === 'object' && body !== null && 'status' in body
    ? (body as { status?: unknown }).status
    : undefined;
```

Сначала проверяется, что это объект и в нём есть поле `status`, и только
потом используется `as`. `as` здесь не заменяет проверку, а помогает
обратиться к свойству после неё.

## Запуск и проверка

```bash
bunx tsc --noEmit
bun test
```

Обе команды должны завершиться успешно. Если хотите проверить HTTP, запустите
сервер:

```bash
bun run dev
```

И попробуйте фильтр:

```bash
curl 'http://localhost:3000/api/tasks?status=done'
curl 'http://localhost:3000/api/tasks?status=cancelled'
```

Первый запрос вернёт одну задачу, второй — ошибку `400`.

## Задание

### Шаг 1. Сделайте type guard явным

В [`src/domain/task.ts`](../src/domain/task.ts) измените сигнатуру
`isRecord`:

```ts
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
```

Это не меняет поведение во время выполнения, но делает намерение явным.

### Шаг 2. Потренируйтесь в сужении

Создайте новый файл `src/playground/narrowing.ts` (каталог
`src/playground` пока отсутствует):

```ts
import { Task } from '../domain/task';

export function describeTask(task: Task | undefined): string {
  if (!task) {
    return 'Задача не найдена';
  }

  return `${task.title} (${task.status})`;
}
```

Проверьте типы. Затем временно попробуйте использовать `task.title` до
проверки `if (!task)` — компилятор должен объяснить, что `task` может быть
`undefined`. Верните проверку.

### Шаг 3. Проверка

```bash
bunx tsc --noEmit
bun test
```

Тесты должны остаться зелёными. Временный файл после упражнения можно
удалить.

## Типичные ошибки

- **Говорить, что `TaskStatus` проверяется во время выполнения.** Это
  только тип; строку из JSON всё равно нужно проверить.
- **Использовать `as` без проверки.** Получится не безопасность, а
  обещание компилятору, которое может быть ложным.
- **Смешивать `null` и `undefined`.** В проекте у них разный смысл.
- **Проверять только `typeof value === 'object'`.** `null` и массив тоже
  объекты; в проекте это учтено в `isRecord`.
- **Забыть `return` после ошибки.** Если не вернуть ответ, код продолжит
  работать с некорректными данными.
- **Сужение не сработало, потому что проверка в другом месте.** TypeScript
  видит только те условия, которые находятся в текущем потоке управления.

## Что дальше

В следующем уроке — функции, массивы, tuples, generics и utility types.
Мы посмотрим, как типы помогают переиспользовать код и не дублировать
описания объектов.

[Урок 03. Функции, массивы, generics →](03-functions-arrays-generics.md)
