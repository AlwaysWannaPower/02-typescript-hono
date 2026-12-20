# Урок 09. Два рантайма: Bun и workerd

[← К оглавлению курса](../README.md) · [Предыдущий урок](08-tests.md) · [Следующий урок →](10-capstone.md)

## Цель

Понять, как один и тот же Hono-код запускается через Bun и через workerd,
зачем нужны отдельные точки входа и сборка Worker. После урока вы
сможете собрать Worker через Bun, запустить его и объяснить, какие
ограничения у серверного рантайма Workers.

## Где тема применяется в проекте

- [`src/server.ts`](../src/server.ts) — запуск через `Bun.serve`;
- [`src/worker.ts`](../src/worker.ts) — default export для workerd;
- [`scripts/build.ts`](../scripts/build.ts) — сборка через `Bun.build`;
- [`workerd/wrangler.jsonc`](../workerd/wrangler.jsonc) — конфигурация
  workerd;
- [`scripts/run-workerd-podman.sh`](../scripts/run-workerd-podman.sh) —
  запуск в Podman.

Общий код для обоих рантаймов:

```text
src/app.ts
src/domain/task.ts
src/store.ts
```

В нём нет `Bun.serve`, `process.env` или работы с файловой системой.
Именно поэтому его можно использовать в двух средах.

## Теория

### Runtime и сборщик — разные вещи

**Runtime** исполняет программу и предоставляет API. Bun предоставляет
`Bun.serve`, `Bun.file`, `Bun.build`, а также многие Node-совместимые
API. workerd предоставляет Web API и специальную модель Workers:
обработчик `fetch(request, env, ctx)`.

**Сборщик** превращает исходники и зависимости в готовый JavaScript.
В этом проекте сборщик — Bun: `Bun.build` собирает `src/worker.ts` в
`workerd/worker.js`.

Поэтому фраза «собираем Worker через Bun и запускаем на workerd» точная:
Bun участвует в разработке и сборке, workerd — в исполнении.

### Вход для Bun

```ts
import { createApp } from './app';

const app = createApp();
const port = Number(process.env.PORT ?? 3000);

Bun.serve({
  port,
  fetch: app.fetch,
});
```

`Bun.serve` запускает HTTP-сервер и на каждый запрос вызывает
`app.fetch`. Здесь используются Bun-специфичные вещи: `Bun.serve` и
`process.env`. Поэтому код вынесен в отдельный файл.

### Вход для workerd

```ts
import { createApp } from './app';

export default createApp();
```

workerd ожидает default export с методом `fetch`. Hono-приложение уже
реализует этот контракт. Никакого `Bun.serve` здесь нет: HTTP-listener
создаёт сам workerd по конфигурации.

### Сборка

[`scripts/build.ts`](../scripts/build.ts):

```ts
const result = await Bun.build({
  entrypoints: ['src/worker.ts'],
  outdir: 'workerd',
  target: 'browser',
  format: 'esm',
  naming: 'worker.js',
  sourcemap: 'inline',
});
```

Почему `target: 'browser'`? Workers — не Node-среда. Код должен
использовать Web API (`Request`, `Response`, `crypto`), а не Node-модули
вроде `node:fs`. Hono и наш код этому соответствуют.

`naming: 'worker.js'` задаёт имя результата. После сборки появляется
`workerd/worker.js`.

### Конфигурация workerd

```jsonc
{
  "name": "learn-typescript-hono",
  "main": "worker.js",
  "compatibility_date": "2026-12-01",
  "no_bundle": true
}
```

- `main` указывает на собранный файл;
- `no_bundle: true` нужен контейнерному образу, в котором нет esbuild:
  сборка уже выполнена Bun;
- `compatibility_date` задаёт дату совместимости runtime-API.

### Запуск

На Bun:

```bash
bun run dev
```

API доступен на `http://localhost:3000`.

На workerd:

```bash
bun run serve:workerd
```

Скрипт из `package.json` сначала вызывает `bun run build`, затем
`workerd serve workerd`. API доступен на `http://localhost:8787`.

В Podman:

```bash
bun run serve:podman
```

Этот скрипт собирает Worker и запускает контейнер с образом
`docker.io/cloudflare/workerd:latest`, монтируя папку `workerd` в
`/app`. Порт `8787` пробрасывается наружу. Если образа нет:

```bash
podman pull docker.io/cloudflare/workerd:latest
```

### Ограничения Workers

В коде Worker нет привычных возможностей Node:

- нельзя читать и писать файлы через `fs`;
- нельзя рассчитывать на долгоживущий процесс и глобальное состояние;
- нет полноценного `process.env`; настройки передаются через bindings
  и окружение конфигурации;
- нельзя использовать нативные Node-аддоны, если runtime их не
  поддерживает;
- операция должна завершиться в рамках запроса/события, а не держать
  бесконечный цикл.

Наш `TaskStore` хранит данные в памяти. Это допустимо для учебного
примера, но при перезапуске процесса данные исчезают. В Worker каждый
экземпляр имеет свою память. Для постоянного хранения нужны D1, KV, R2,
Durable Objects или внешняя база. Это тема следующего курса, а не
часть текущего API.

### Почему Hono переносим

Hono работает с Web API `Request`/`Response` и предоставляет метод
`fetch`. Поэтому один и тот же `createApp()` можно:

- передать в `Bun.serve`;
- экспортировать как Worker;
- использовать в тесте через `app.request`.

Различия между средами остаются в адаптерах запуска, а не в бизнес-коде.

## Запуск и проверка

```bash
bunx tsc --noEmit
bun test
bun run build
```

Ожидаемый результат:

- проверка типов без ошибок;
- тесты зелёные;
- в `workerd/worker.js` появился собранный файл.

Запустите Bun-версию:

```bash
bun run dev
```

Во втором терминале:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/api/tasks
```

Остановите сервер. Затем запустите workerd:

```bash
bun run serve:workerd
```

И проверьте те же адреса на порту `8787`:

```bash
curl http://localhost:8787/health
curl http://localhost:8787/api/tasks
```

Ответы должны совпасть.

## Задание

1. Запустите API на Bun и создайте задачу через `curl`.
2. Остановите сервер и запустите снова. Убедитесь, что задача исчезла.
   Объясните, почему так происходит.
3. Запустите API на workerd и повторите проверку на порту `8787`.
4. Остановите workerd и запустите снова. Новая задача снова исчезнет.
5. Попробуйте запустить workerd в Podman, если у вас есть Podman и образ.
6. Ответьте себе на вопросы:
   - почему `src/server.ts` не используется в Worker?
   - почему в `src/app.ts` нет `Bun.serve`?
   - что делает Bun, а что workerd?
   - где потребуется хранилище, если данные должны переживать перезапуск?

Эта часть не требует изменения кода. Её цель — увидеть границу между
рантаймами и не путать сборку с исполнением.

## Типичные ошибки

- **Запускать workerd без сборки.** Если запускать `workerd serve`
  вручную, сначала нужен `bun run build`; готовый скрипт делает это
  сам.
- **Использовать порт 3000 для workerd.** У workerd порт `8787`.
- **Импортировать Node-модули в общий код.** Он должен оставаться
  переносимым; Node-специфичные вещи — в адаптере Bun.
- **Ожидать, что `TaskStore` сохранит данные после перезапуска.**
  Это память процесса.
- **Считать, что `Bun.build` запускает Worker.** Он только собирает
  файл.
- **Путать `target: 'browser'` с запуском в браузере.** Это выбор
  доступных API при сборке, а не браузерное приложение.

## Что дальше

Вы прошли все основные темы. В последнем уроке нужно самостоятельно
расширить API, применить типы, валидацию, тесты и проверить результат
на обоих рантаймах.

[Урок 10. Итоговое задание →](10-capstone.md)
