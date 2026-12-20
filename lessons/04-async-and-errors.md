# Урок 04. Асинхронность и ошибки

[← К оглавлению курса](../README.md) · [Предыдущий урок](03-functions-arrays-generics.md) · [Следующий урок →](05-modules-and-architecture.md)

## Цель

Понять, как работают `Promise`, `async` и `await`, почему обработчики
`POST` и `PATCH` объявлены асинхронными и как отличать ожидаемую
HTTP-ошибку от неожиданного исключения. После урока вы должны уметь
прочитать асинхронный обработчик и написать для него тест.

## Где тема применяется в проекте

- [`src/app.ts`](../src/app.ts):
  - `app.post('/api/tasks', async c => ...)`;
  - `app.patch('/api/tasks/:id/status', async c => ...)`;
  - `await c.req.json()` в `try/catch`.
- [`test/app.test.ts`](../test/app.test.ts):
  - `await createApp().request(...)`;
  - `await response.json()`.
- [`src/store.ts`](../src/store.ts) — методы синхронные, но вызываются
  из асинхронных обработчиков.

## Теория

### Синхронный и асинхронный код

Синхронная функция возвращает результат сразу:

```ts
const tasks = store.list(); // Task[]
```

Асинхронная операция возвращает не результат, а обещание:

```ts
const response = app.request('/health'); // Promise<Response>
```

`Promise<T>` — это объект, который в будущем станет значением типа `T`
или завершится ошибкой. У обещания три состояния: ожидание, успех,
ошибка.

Чтобы получить значение из `Promise`, его нужно дождаться:

```ts
const response = await app.request('/health');
```

`await` можно использовать только внутри `async`-функции.

### `async` и `await`

Если функция объявлена `async`, она всегда возвращает `Promise`:

```ts
async function load(): Promise<string> {
  return 'готово';
}
```

Внутри неё можно писать `await`:

```ts
const response = await app.request('/api/tasks');
const body = await response.json();
```

`response.json()` тоже возвращает `Promise`: тело HTTP-ответа читается
асинхронно. Поэтому в тестах используется `await`.

### Почему обработчики Hono асинхронные

Тело запроса приходит по сети не мгновенно. `c.req.json()` разбирает его
асинхронно:

```ts
app.post('/api/tasks', async c => {
  const body = await c.req.json();
  // ...
});
```

Если убрать `async`, нельзя будет использовать `await`. Если убрать
`await`, переменная `body` получит `Promise`, а не данные.

### Ожидаемые ошибки и исключения

В HTTP API есть два разных вида проблем.

**Ожидаемая ошибка** — клиент прислал неверные данные. Это часть
контракта API:

```ts
return c.json({ error: 'Task not found' }, 404);
```

Мы возвращаем ответ с нужным статусом. Исключение не бросаем.

**Неожиданное исключение** — сломался код или внешний ресурс. Например,
`c.req.json()` не смог разобрать тело. В проекте это перехвачено:

```ts
try {
  body = await c.req.json();
} catch {
  return c.json({ error: 'Request body must be valid JSON' }, 400);
}
```

Здесь `catch` без переменной: нам не нужен текст ошибки, важно только,
что JSON невалиден. Если детали всё же нужны, переменная в `catch` имеет
тип `unknown`:

```ts
catch (error) {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(message);
}
```

Аннотировать `error` как `Error` нельзя: в JavaScript можно бросить что
угодно, поэтому TypeScript считает значение в `catch` неизвестным.

### HTTP-статусы вместо исключений

В проекте используются:

| Ситуация | Статус |
|---|---|
| успешный `GET` | `200` |
| успешное создание | `201` |
| невалидный JSON | `400` |
| невалидные поля | `400` |
| неизвестный статус в query/body | `400` |
| задача не найдена | `404` |
| неизвестный маршрут | `404` |

`500` — для непредвиденной ошибки сервера. Мы не показываем клиенту
stack trace и внутренние подробности.

В текущем проекте нет собственного `app.onError`; если в коде возникнет
неперехваченное исключение, Hono вернёт ответ по умолчанию. Это можно
улучшить отдельным упражнением, но сначала нужно понять обычный поток.

### Полезные конструкции

Последовательное ожидание:

```ts
const response = await app.request('/api/tasks');
const body = await response.json();
```

Параллельное ожидание независимых операций (в проекте пока не
используется):

```ts
const [first, second] = await Promise.all([
  app.request('/api/tasks'),
  app.request('/health'),
]);
```

Не используйте `Promise.all` там, где операции должны идти
последовательно.

## Запуск и проверка

```bash
bunx tsc --noEmit
bun test
bun run dev
```

В другом терминале проверьте ошибочный JSON:

```bash
curl -i -X POST http://localhost:3000/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{not json'
```

Ожидается `400` и JSON:

```json
{"error":"Request body must be valid JSON"}
```

## Задание

### Шаг 1. Два асинхронных теста для `PATCH`

В [`test/app.test.ts`](../test/app.test.ts) пока нет тестов на неуспешный
`PATCH`. Добавьте их в конец файла:

```ts
it('rejects an invalid status update', async () => {
  const response = await createApp().request('/api/tasks/task-1/status', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'flying' }),
  });

  expect(response.status).toBe(400);
});

it('returns 404 when updating a missing task', async () => {
  const response = await createApp().request('/api/tasks/missing/status', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'done' }),
  });

  expect(response.status).toBe(404);
});
```

Оба теста используют `await`, потому что `app.request` возвращает
`Promise<Response>`.

### Шаг 2. Обработка `unknown`-ошибки

Создайте временный файл `src/playground/errors.ts`:

```ts
export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Unknown error';
}
```

Проверьте типы и удалите файл после упражнения.

### Шаг 3. Проверка

```bash
bun test
bunx tsc --noEmit
```

Все тесты должны пройти. Если вы добавили тесты к девяти исходным, их
станет одиннадцать (плюс те, что вы могли добавить в других уроках).

## Типичные ошибки

- **Забыть `await` перед `c.req.json()` или `app.request()`.** В
  переменной окажется `Promise`, а не данные/ответ.
- **Сделать обработчик без `async`, но использовать `await`.** Будет
  ошибка компиляции.
- **Считать, что `catch (error)` имеет тип `Error`.** Безопасно начинать
  с `unknown` и проверять `instanceof`.
- **Бросать исключение для ожидаемой ошибки клиента.** Для `400`/`404`
  лучше вернуть JSON с нужным статусом.
- **Показывать клиенту внутренние сообщения исключений.** В production
  это может раскрыть детали реализации.
- **Проверять `response.status` до `await`.** Сначала нужно дождаться
  ответа.

## Что дальше

В следующем уроке мы разберём, как разделить код на модули и слои, зачем
приложению фабрика `createApp` и как заменить зависимость от конкретного
`TaskStore` на интерфейс.

[Урок 05. Модули и архитектура →](05-modules-and-architecture.md)
