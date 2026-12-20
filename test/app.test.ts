import { describe, expect, it } from 'bun:test';
import { createApp } from '../src/app';

describe('Hono tasks API', () => {
  it('answers health check', async () => {
    const response = await createApp().request('/health');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      service: 'learn-typescript-hono',
    });
  });

  it('returns seeded tasks', async () => {
    const response = await createApp().request('/api/tasks');
    const body = (await response.json()) as { items: unknown[]; count: number };
    expect(response.status).toBe(200);
    expect(body.items).toHaveLength(3);
    expect(body.count).toBe(3);
  });

  it('filters tasks by status', async () => {
    const response = await createApp().request('/api/tasks?status=done');
    const body = (await response.json()) as {
      items: { status: string }[];
    };
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.status).toBe('done');
  });

  it('rejects an unknown status filter', async () => {
    const response = await createApp().request('/api/tasks?status=cancelled');
    expect(response.status).toBe(400);
  });

  it('creates a task', async () => {
    const app = createApp();
    const response = await app.request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Проверить первый образец',
        status: 'planned',
        dueDate: '2026-04-01',
      }),
    });
    const task = (await response.json()) as { id: string; title: string };
    expect(response.status).toBe(201);
    expect(task.title).toBe('Проверить первый образец');

    const listResponse = await app.request('/api/tasks');
    const list = (await listResponse.json()) as { count: number };
    expect(list.count).toBe(4);
  });

  it('rejects invalid JSON', async () => {
    const response = await createApp().request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    });
    expect(response.status).toBe(400);
  });

  it('rejects an invalid task', async () => {
    const response = await createApp().request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'x', status: 'flying', dueDate: '31.12.2026' }),
    });
    const body = (await response.json()) as { details: string[] };
    expect(response.status).toBe(400);
    expect(body.details.length).toBeGreaterThan(0);
  });

  it('returns 404 for a missing task', async () => {
    const response = await createApp().request('/api/tasks/missing');
    expect(response.status).toBe(404);
  });

  it('updates task status', async () => {
    const app = createApp();
    const response = await app.request('/api/tasks/task-1/status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'in_progress' }),
    });
    const task = (await response.json()) as { status: string };
    expect(response.status).toBe(200);
    expect(task.status).toBe('in_progress');
  });
});
