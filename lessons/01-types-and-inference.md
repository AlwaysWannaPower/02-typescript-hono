# Урок 01. Типы и вывод типов

[← К оглавлению курса](../README.md) · [Следующий урок →](02-objects-unions-narrowing.md)

## Цель

Понять, зачем нужен TypeScript, как он проверяет программу до запуска и
почему в проекте включён строгий режим. После урока вы должны уметь
объяснить, откуда берётся тип у переменной и зачем нужна команда
`bunx tsc --noEmit`.

## Где тема применяется в проекте

- [`tsconfig.json`](../tsconfig.json) — настройки проверки типов.
- [`src/domain/task.ts`](../src/domain/task.ts) — типы `Task`, `TaskInput`,
  `TaskStatus`, массивы ошибок и статусов.
- [`src/store.ts`](../src/store.ts) — `Map<string, Task>` и массивы задач.
- [`src/server.ts`](../src/server.ts) — вывод типа у `port`.
- [`src/app.ts`](../src/app.ts) — `unknown` для тела запроса и `as` после
  проверки.
- [`test/app.test.ts`](../test/app.test.ts) — `as` при разборе JSON-ответа.

## Теория

### JavaScript и TypeScript

JavaScript — динамический язык. Значение любого типа можно положить в
переменную, а ошибка обнаружится только во время выполнения:

```js
function add(a, b) {
  return a + b;
}

add(2, '3'); // в JavaScript получится строка "23"
```

TypeScript добавляет к JavaScript статическую систему типов. Компилятор
проверяет, согласованы ли типы, ещё до запуска. Но после проверки
аннотации типов стираются: в браузере или Bun выполняется обычный
JavaScript. Именно поэтому TypeScript не может сам проверить JSON,
пришедший по сети, — для этого нужны проверки во время выполнения. Они
будут в уроке 07.

### Аннотации и вывод типов

Тип можно указать явно:

```ts
const port: number = 3000;
const serviceName: string = 'learn-typescript-hono';
```

Но чаще TypeScript выводит тип сам:

```ts
const port = 3000;                  // number
const serviceName = 'api';          // string
const isReady = true;               // boolean
```

В проекте это видно в [`src/server.ts`](../src/server.ts):

```ts
const port = Number(process.env.PORT ?? 3000);
```

`process.env.PORT` имеет тип `string | undefined`. Оператор `??` заменяет
`undefined` на число `3000`, а `Number(...)` превращает результат в
`number`. Явно писать `: number` здесь не обязательно.

Правило: **аннотацию пишут там, где она помогает читателю или задаёт
контракт функции.** Не нужно указывать тип у каждой переменной.

### Базовые типы

| Тип | Пример |
|---|---|
| `string` | `'planned'`, `'task-1'` |
| `number` | `3000`, `120` |
| `boolean` | `true`, `false` |
| `null` | `null` — «значения нет» |
| `undefined` | `undefined` — «значение не задано» |
| массив | `Task[]`, `string[]` |
| объект | `{ title: string; done: boolean }` |

В проекте тип задачи описан так:

```ts
export type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  createdAt: string;
};
```

Здесь `dueDate` может быть строкой с датой или `null`. Это не то же самое,
что необязательное поле: поле обязано присутствовать, но его значение
может быть `null`.

### Массивы

```ts
const statuses: TaskStatus[] = ['planned', 'in_progress', 'done', 'blocked'];
const errors: string[] = [];
const tasks: Task[] = [];
```

`Task[]` читается как «массив элементов типа `Task`».

### Литеральные типы

Строка `'done'` имеет не только тип `string`, но и более узкий тип
`'done'`. В следующем уроке мы разберём, как из таких значений собирают
объединение `TaskStatus`, которое не даёт передать случайную строку.

### `strict` и `tsconfig.json`

В `tsconfig.json` проекта включено:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"],
    "types": ["bun"],
    "strict": true,
    "noImplicitAny": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "skipLibCheck": true
  }
}
```

Что здесь важно:

- `target` задаёт JavaScript, в который превращается TypeScript. У нас это
  современный `ES2022`.
- `module` и `moduleResolution` говорят, как работать с импортами.
- `lib` подключает типы стандартной библиотеки и браузерных API.
- `types: ["bun"]` подключает типы Bun: `Bun.serve`, `process.env` и т.д.
- `strict` включает набор строгих проверок.
- `noImplicitAny` запрещает неявный `any`.
- `noUncheckedIndexedAccess` заставляет помнить, что `array[0]` может быть
  `undefined`. Поэтому в тестах вы видите `body.items[0]?.status`.
- `noEmit: true` означает, что `tsc` только проверяет типы и не создаёт
  файлы. Сборкой занимается Bun.

### Проверка типов отдельно от запуска

```bash
bunx tsc --noEmit
bun run typecheck
```

Обе команды делают одно и то же: запускают TypeScript-компилятор в режиме
проверки. Если ошибок нет, команда завершается молча. Это нормальный
результат.

`bun run dev` запускает сервер, но не заменяет проверку типов. Bun умеет
исполнять TypeScript, однако не выполняет все статические проверки
`tsc`.

### Type assertion: `as`

В проекте встречается запись:

```ts
status: status as TaskStatus
```

и в тестах:

```ts
const body = (await response.json()) as { items: unknown[]; count: number };
```

`as` — это обещание компилятору: «поверь, что значение имеет такой тип».
Оно не проверяет данные во время выполнения. Если обещание ошибочно,
программа всё равно может упасть. Поэтому `as` допустим только после
настоящей проверки или там, где форма данных гарантирована.

## Запуск и проверка

Из папки `02-typescript-hono`:

```bash
bun install
bunx tsc --noEmit
bun test
```

Ожидаемый результат:

- `bunx tsc --noEmit` завершается без вывода и с кодом `0`;
- `bun test` показывает 9 успешных тестов.

Сервер для этого урока запускать не обязательно, но если хотите увидеть
живой API:

```bash
bun run dev
```

Во втором терминале:

```bash
curl http://localhost:3000/health
```

## Задание

1. Создайте новый файл `src/playground/types.ts` (каталог `src/playground`
   в проекте сейчас отсутствует — создайте его).

```ts
const port = 3000;
const serviceName = 'learn-typescript-hono';
const isReady = true;
const taskIds: string[] = ['task-1', 'task-2'];
const maybeTitle: string | null = null;

console.log(port, serviceName, isReady, taskIds, maybeTitle);
```

2. Запустите проверку:

```bash
bunx tsc --noEmit
```

Ошибок быть не должно.

3. Добавьте в файл строку с заведомо неверным присваиванием:

```ts
const broken: number = '3000';
```

4. Снова запустите `bunx tsc --noEmit`. Прочитайте сообщение об ошибке
   целиком: в нём будет тип `string`, ожидаемый тип `number` и имя файла.
5. Удалите строку с `broken`, убедитесь, что проверка снова проходит, и
   удалите временный файл или весь каталог `src/playground`, чтобы не
   оставлять учебный мусор в проекте.

## Типичные ошибки

- **Ожидать, что `bun run dev` проверит типы.** Он исполнит код, но
  статическую проверку делает `bunx tsc --noEmit`.
- **Использовать `any` вместо `unknown`.** `any` отключает проверку и
  переносит ошибку в момент выполнения.
- **Писать `as` вместо проверки.** `as` не валидирует JSON.
- **Забыть про `noUncheckedIndexedAccess`.** После `array[0]` тип может
  быть `T | undefined`; используйте проверку или `?.`.
- **Считать `null` и `undefined` одним и тем же.** В проекте они
  различаются: дата может быть `null`, а результат поиска — `undefined`.
- **Аннотировать всё подряд.** Это шум; типы должны прояснять контракт.

## Что дальше

В следующем уроке мы разберём, из чего складываются типы-объединения,
зачем нужны `type` и `interface`, как работает narrowing и почему
`unknown` безопаснее `any`.

[Урок 02. Объекты, объединения и сужение →](02-objects-unions-narrowing.md)
