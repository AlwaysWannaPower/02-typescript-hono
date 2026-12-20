# Урок 06. Основы Hono

[← К оглавлению курса](../README.md) · [Предыдущий урок](05-modules-and-architecture.md) · [Следующий урок →](07-validation-and-http.md)

## Цель

Научиться читать и писать маршруты Hono: понимать, откуда берутся
`query`, `path` и тело запроса, как возвращается JSON и чем отличается
`app.fetch` от запуска сервера. После урока вы сможете добавить новый
GET-маршрут и проверить его через `curl` и тест.

## Где тема применяется в проекте

- [`src/app.ts`](../src/app.ts) — все маршруты приложения;
- [`src/server.ts`](../src/server.ts) — `Bun.serve` получает `app.fetch`;
- [`src/worker.ts`](../src/worker.ts) — экспортирует приложение как
  обработчик запросов;
- [`test/app.test.ts`](../test/app.test.ts) — вызывает `app.request()`
  без сетевого сервера.

Текущие маршруты:

```text
GET    /health
GET    /api/tasks
GET    /api/tasks?status=done
GET    /api/tasks/:id
POST   /api/tasks
PATCH  /api/tasks/:id/status
```

## Теория

### Приложение и маршрут

Hono-приложение создаётся так:

```ts
import { Hono } from 'hono';

const app = new Hono();
```

Маршрут связывает HTTP-метод и путь с функцией-обработчиком:

```ts
app.get('/health', c => {
  return c.json({ ok: true });
});
```

В проекте приложение создаётся внутри `createApp()`, чтобы каждый
экземпляр имел своё хранилище. Это мы разобрали в уроке 05.

### Контекст `c`

Обработчик получает контекст запроса — объект `c`. Через него читают
входные данные и формируют ответ:

| Запись | Что делает |
|---|---|
| `c.req.query('status')` | читает query-параметр `?status=...` |
| `c.req.param('id')` | читает параметр маршрута `:id` |
| `c.req.json()` | читает и разбирает JSON-тело |
| `c.json(data)` | возвращает JSON со статусом `200` |
| `c.json(data, 201)` | возвращает JSON с указанным статусом |
| `c.body(null, 204)` | возвращает пустой ответ с указанным статусом |

`c.req.query()` возвращает `string | undefined`. Если параметра нет,
будет `undefined`.

### Query-параметры

В `GET /api/tasks`:

```ts
const status = c.req.query('status');

if (status !== undefined && !isTaskStatus(status)) {
  return c.json({ error: 'Unknown status' }, 400);
}

return c.json({ items: store.list(status) });
```

Query-параметры всегда приходят строками. Даже `?limit=10` — это строка
`'10'`, а не число. Поэтому проверка статуса здесь обязательна.

### Path-параметры

Маршрут:

```ts
app.get('/api/tasks/:id', c => {
  const id = c.req.param('id');
  const task = store.get(id);

  if (!task) {
    return c.json({ error: 'Task not found' }, 404);
  }

  return c.json(task);
});
```

`:id` — динамическая часть пути. Для запроса `/api/tasks/task-1`
`c.req.param('id')` вернёт `'task-1'`.

Если нужно несколько параметров, используйте несколько сегментов:
`/api/tasks/:taskId/comments/:commentId`.

### Тело запроса

Для `POST` и `PATCH` тело обычно JSON:

```ts
app.post('/api/tasks', async c => {
  let body: unknown;

  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Request body must be valid JSON' }, 400);
  }

  // ...
});
```

`c.req.json()` — асинхронный метод. Он может выбросить исключение, если
тело не является корректным JSON. Поэтому он находится в `try/catch`.
Помните, что после разбора тип `body` всё ещё `unknown`; подробная
валидация будет в уроке 07.

### Response и JSON

`c.json(data, status)` создаёт HTTP-ответ с заголовком
`Content-Type: application/json` и сериализованным телом. Второй аргумент
необязателен, по умолчанию `200`.

```ts
return c.json({ ok: true });       // 200
return c.json(task, 201);          // 201
return c.json({ error: '...' }, 400);
```

Не возвращайте обычный объект вместо `c.json`: Hono ожидает `Response`
или его `Promise`.

### `notFound` и неизвестные маршруты

В конце [`src/app.ts`](../src/app.ts):

```ts
app.notFound(c => c.json({ error: 'Not found' }, 404));
```

Если ни один маршрут не совпал, клиент получит JSON и статус `404` вместо
HTML-страницы ошибки.

### Порядок маршрутов

Если один маршрут может совпасть с другим, статические пути регистрируйте
раньше динамических. Например, `/api/tasks/summary` и
`/api/tasks/:id`: слово `summary` может попасть в `:id`. В нашем проекте
такого конфликта пока нет, но при добавлении новых путей об этом стоит
помнить.

### `app.request` и реальный сервер

В тестах используется:

```ts
const response = await createApp().request('/api/tasks');
```

`app.request()` создаёт `Request` и вызывает обработчик напрямую, без
TCP-порта. Поэтому тесты быстрые и не зависят от запущенного сервера.

В [`src/server.ts`](../src/server.ts) тот же `app.fetch` передаётся в
`Bun.serve`. В [`src/worker.ts`](../src/worker.ts) приложение
экспортируется как default export. Один и тот же объект Hono работает в
трёх сценариях: тест, Bun-сервер, Worker.

## Запуск и проверка

```bash
bun run dev
```

В другом терминале:

```bash
curl -i http://localhost:3000/health
curl -i http://localhost:3000/api/tasks
curl -i http://localhost:3000/api/tasks/task-1
curl -i http://localhost:3000/api/tasks/missing
curl -i http://localhost:3000/api/unknown
```

Ожидаемо:

- `/health` — `200` и JSON;
- `/api/tasks` — список из трёх задач и `count: 3`;
- `/api/tasks/task-1` — одна задача;
- `/api/tasks/missing` — `404`;
- `/api/unknown` — `404` от `app.notFound`.

## Задание

### Шаг 1. Добавьте маршрут `/api/summary`

В [`src/app.ts`](../src/app.ts), после маршрута `GET /api/tasks` и до
маршрута `GET /api/tasks/:id`, добавьте:

```ts
app.get('/api/summary', c => {
  const items = store.list();
  return c.json({ total: items.length });
});
```

`store` доступен внутри `createApp`, потому что маршруты замыкаются на
параметр фабрики.

### Шаг 2. Проверьте через сервер

Остановите и снова запустите `bun run dev`, затем:

```bash
curl -i http://localhost:3000/api/summary
```

Если вы не создавали новых задач, ответ будет:

```json
{"total":3}
```

### Шаг 3. Проверка типов и тестов

```bash
bunx tsc --noEmit
bun test
```

Новый маршрут не должен ломать существующие тесты.

### Дополнительно

Попробуйте вернуть в `/api/summary` ещё и `status: 'ok'`, а затем удалите
лишнее поле. Это упражнение на то, что структура ответа — ваш контракт;
меняйте её осознанно.

## Типичные ошибки

- **Забыть `return` перед `c.json(...)`.** Обработчик вернёт `undefined`.
- **Использовать `req.body` как в некоторых других фреймворках.** В Hono
  работают `c.req.json()`, `c.req.text()` и другие методы контекста.
- **Считать query-параметр числом.** Он всегда строка или `undefined`.
- **Не проверять `undefined` после `c.req.param`.** Параметр может
  отсутствовать, если маршрут не совпал.
- **Регистрировать динамический маршрут раньше статического.** Можно
  получить неожиданный захват пути.
- **Писать `c.json` вне `return`.** Ответ не будет отправлен.
- **Думать, что `app.request()` — это сетевой запрос.** Это вызов
  обработчика в том же процессе.

## Что дальше

В следующем уроке займёмся главным: как проверить данные, которые
пришли из сети, и почему TypeScript-типы не заменяют такую проверку.

[Урок 07. Валидация и HTTP →](07-validation-and-http.md)
