import { Hono } from 'hono';
import { isTaskStatus, validateTaskInput } from './domain/task';
import { TaskStore } from './store';

export function createApp(store = new TaskStore()) {
  const app = new Hono();

  app.get('/health', c =>
    c.json({
      ok: true,
      service: 'learn-typescript-hono',
    }),
  );

  app.get('/api/tasks', c => {
    const status = c.req.query('status');
    if (status !== undefined && !isTaskStatus(status)) {
      return c.json(
        {
          error: 'Unknown status',
          allowed: ['planned', 'in_progress', 'done', 'blocked'],
        },
        400,
      );
    }

    const items = store.list(status);
    return c.json({ items, count: items.length });
  });

  app.get('/api/tasks/:id', c => {
    const task = store.get(c.req.param('id'));
    if (!task) {
      return c.json({ error: 'Task not found' }, 404);
    }
    return c.json(task);
  });

  app.post('/api/tasks', async c => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Request body must be valid JSON' }, 400);
    }

    const result = validateTaskInput(body);
    if (!result.ok) {
      return c.json({ error: 'Validation failed', details: result.errors }, 400);
    }

    return c.json(store.create(result.value), 201);
  });

  app.patch('/api/tasks/:id/status', async c => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Request body must be valid JSON' }, 400);
    }

    const status =
      typeof body === 'object' && body !== null && 'status' in body
        ? (body as { status?: unknown }).status
        : undefined;

    if (!isTaskStatus(status)) {
      return c.json(
        {
          error: 'Unknown status',
          allowed: ['planned', 'in_progress', 'done', 'blocked'],
        },
        400,
      );
    }

    const task = store.updateStatus(c.req.param('id'), status);
    if (!task) {
      return c.json({ error: 'Task not found' }, 404);
    }
    return c.json(task);
  });

  app.notFound(c => c.json({ error: 'Not found' }, 404));

  return app;
}
