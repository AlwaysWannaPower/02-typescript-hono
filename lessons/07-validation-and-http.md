# Урок 07. Валидация и HTTP

[← К оглавлению курса](../README.md) · [Предыдущий урок](06-hono-basics.md) · [Следующий урок →](08-tests.md)

## Цель

Понять, почему TypeScript-типы не защищают от данных из сети, и научиться
проверять тело запроса и параметры во время выполнения. После урока вы
сможете прочитать `validateTaskInput`, объяснить каждый шаг и написать
тесты для правил валидации.

## Где тема применяется в проекте

- [`src/domain/task.ts`](../src/domain/task.ts) — вся логика проверки:
  `isTaskStatus`, `isRecord`, `isValidDate`, `validateTaskInput`.
- [`src/app.ts`](../src/app.ts) — вызов валидации в `POST /api/tasks` и
  проверка статуса в `PATCH /api/tasks/:id/status`.
- [`test/app.test.ts`](../test/app.test.ts) — тесты на невалидный JSON и
  невалидное тело.

## Теория

### Тип — это обещание, а не проверка

В коде можно написать:

```ts
type CreateTaskBody = {
  title: string;
  status: TaskStatus;
  dueDate?: string;
};

const body = (await c.req.json()) as CreateTaskBody;
```

TypeScript будет считать, что у `body` есть `title` нужной длины и
правильный `status`. Но во время выполнения в теле может быть что угодно:

```json
{"title":"x","status":"flying","dueDate":"вчера"}
```

Аннотация типа и `as` не проверяют JSON. Браузер не знает о типах
TypeScript, а сеть может прислать любой текст. Поэтому данные,
пришедшие из HTTP, нужно проверять вручную или библиотекой-валидатором.
В этом проекте проверка написана вручную, чтобы понять механику.

### Форма входа: `unknown`

В [`src/app.ts`](../src/app.ts):

```ts
let body: unknown;
body = await c.req.json();
```

`unknown` — безопасная отправная точка. Компилятор не разрешит читать
свойства, пока вы не докажете, что это объект с нужными полями.

### Проверка записи

```ts
function isRecord(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
```

Здесь отсекаются три случая:

- примитивы (`string`, `number`, `boolean`) — `typeof` не `object`;
- `null` — отдельная проверка, потому что `typeof null === 'object'`;
- массивы — `Array.isArray`.

Без этих проверок обращение к `value.title` могло бы упасть.

### Накопление ошибок

`validateTaskInput` не бросает исключение при первой проблеме. Он
собирает все ошибки в массив:

```ts
const errors: string[] = [];

if (title.length < 3) {
  errors.push('title must contain at least 3 characters');
}

if (title.length > 120) {
  errors.push('title must be shorter than 120 characters');
}

// ...

if (errors.length > 0) {
  return { ok: false, errors };
}
```

Так клиент получает сразу все замечания, а не только первое. Формат
результата — discriminated union:

```ts
export type ValidationResult =
  | { ok: true; value: TaskInput }
  | { ok: false; errors: string[] };
```

Он уже разбирался в уроке 02. Здесь важно, что `value` существует
только в успешной ветке.

### Правила текущего проекта

`validateTaskInput` проверяет:

1. `value` — объект, а не массив и не `null`.
2. `title` — строка; обрезается через `.trim()`; длина от 3 до 120.
3. `status` — одно из четырёх значений; если отсутствует, используется
   `'planned'`.
4. `dueDate` — отсутствует, `null` или строка формата `YYYY-MM-DD`,
   обозначающая реальную дату.

Обратите внимание на разницу:

```ts
const status = value.status ?? 'planned';
```

Оператор `??` срабатывает только для `null` или `undefined`. Если
клиент прислал пустую строку `''`, это не сработает — она попадёт в
проверку статуса и вызовет ошибку.

### Проверка даты

```ts
function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
```

Регулярное выражение проверяет только форму. Строка `2026-02-31`
формально похожа на дату, поэтому выполняется обратное сравнение:
JavaScript нормализует невозможную дату, и строка перестанет совпадать.
Так отсекаются несуществующие числа.

Дата трактуется как UTC-полночь. Это важно: иначе часовой пояс браузера
мог бы сдвинуть день.

### Проверка статуса в query и body

`isTaskStatus` используется в двух местах:

```ts
const status = c.req.query('status');

if (status !== undefined && !isTaskStatus(status)) {
  return c.json({ error: 'Unknown status' }, 400);
}
```

и в `PATCH`:

```ts
if (!isTaskStatus(status)) {
  return c.json(
    {
      error: 'Unknown status',
      allowed: ['planned', 'in_progress', 'done', 'blocked'],
    },
    400,
  );
}
```

Проверка одна, а контексты разные. Вынесение её в отдельную функцию
уменьшает дублирование.

### HTTP-статусы и формат ошибок

Проект использует единый принцип:

| Случай | Статус | Тело |
|---|---|---|
| создано | `201` | созданная задача |
| ошибка данных | `400` | `{ error, details? }` |
| задача не найдена | `404` | `{ error }` |
| неизвестный путь | `404` | `{ error }` |

Проверяйте не только код ответа, но и форму JSON. Клиенту важно знать,
какое поле не прошло проверку. При этом текст ошибки не должен содержать
внутренние stack trace или SQL.

### Где остановиться

Валидация не должна превращаться в бизнес-логику. Проверка «строка не
короче 3 символов» — это правило формата. Правило «нельзя завершить
задачу раньше срока» уже потребовало бы доступа к датам и отдельного
обсуждения. Пока таких правил нет.

Также не нужно валидировать поля, которых нет в контракте. Если клиент
прислал лишнее поле, текущий код его игнорирует; это осознанное поведение.

## Запуск и проверка

```bash
bun run dev
```

В другом терминале:

```bash
curl -i -X POST http://localhost:3000/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"title":"x","status":"flying","dueDate":"31.12.2026"}'
```

Ожидается `400` и JSON с массивом `details`.

Проверьте также успешный запрос:

```bash
curl -i -X POST http://localhost:3000/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"title":"Проверить подшипник","status":"planned","dueDate":"2026-04-01"}'
```

## Задание

### Шаг 1. Создайте unit-тесты доменной валидации

Создайте новый файл `test/domain/task.test.ts` (каталог `test/domain` пока
отсутствует — создайте его):

```ts
import { describe, expect, it } from 'bun:test';
import {
  isTaskStatus,
  validateTaskInput,
} from '../../src/domain/task';

describe('validateTaskInput', () => {
  it('accepts a valid task and trims the title', () => {
    const result = validateTaskInput({
      title: '  Проверить образец  ',
      status: 'done',
      dueDate: '2026-04-01',
    });

    expect(result).toEqual({
      ok: true,
      value: {
        title: 'Проверить образец',
        status: 'done',
        dueDate: '2026-04-01',
      },
    });
  });

  it('uses defaults for status and dueDate', () => {
    expect(validateTaskInput({ title: 'Проверить образец' })).toEqual({
      ok: true,
      value: {
        title: 'Проверить образец',
        status: 'planned',
        dueDate: null,
      },
    });
  });

  it('rejects a short title', () => {
    const result = validateTaskInput({ title: 'x' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain(
        'title must contain at least 3 characters',
      );
    }
  });

  it('rejects an impossible date', () => {
    const result = validateTaskInput({
      title: 'Проверить образец',
      dueDate: '2026-02-31',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('dueDate must use YYYY-MM-DD format');
    }
  });

  it('rejects an unknown status', () => {
    const result = validateTaskInput({
      title: 'Проверить образец',
      status: 'flying',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain(
        'status must be one of: planned, in_progress, done, blocked',
      );
    }
  });
});

describe('isTaskStatus', () => {
  it('narrows a known status and rejects an unknown one', () => {
    expect(isTaskStatus('done')).toBe(true);
    expect(isTaskStatus('flying')).toBe(false);
    expect(isTaskStatus(undefined)).toBe(false);
  });
});
```

Обратите внимание: после `expect(result.ok).toBe(false)` TypeScript ещё не
знает, что `result` имеет ветку с `errors`. Поэтому нужна проверка
`if (!result.ok)` — она сужает тип.

### Шаг 2. Проверьте

```bash
bun test
bunx tsc --noEmit
```

Новые тесты должны пройти. Если вы выполняли упражнения предыдущих
уроков, общее количество тестов будет больше девяти.

### Шаг 3. Проверьте HTTP вручную

Запустите сервер и повторите ошибочный `POST` из раздела «Запуск и
проверка». Убедитесь, что ответ содержит `error: "Validation failed"` и
несколько элементов в `details`.

## Типичные ошибки

- **Проверять данные только типами.** `as CreateTaskBody` не заменяет
  runtime-валидацию.
- **Использовать `value.title.trim()` без проверки `value`.** При
  неверном теле будет исключение.
- **Забыть `return` после ветки с ошибками.** Функция продолжится и
  вернёт неправильный результат.
- **Проверять дату только регуляркой.** `2026-02-31` пройдёт форму, но
  это не дата.
- **Считать `??` заменой пустой строки.** Для `''` он не сработает.
- **Добавлять `any` в тестах.** Лучше описать форму ответа или
  использовать проверку.

## Что дальше

В следующем уроке мы систематизируем тесты: что именно проверяет каждый
из девяти существующих тестов, почему `createApp()` вызывают в каждом
тесте и какие сценарии ещё не покрыты.

[Урок 08. Тесты →](08-tests.md)
