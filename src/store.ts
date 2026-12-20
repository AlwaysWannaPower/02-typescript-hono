import { Task, TaskInput, TaskStatus } from './domain/task';

const seedTasks: Task[] = [
  {
    id: 'task-1',
    title: 'Согласовать конструкцию жатки',
    status: 'done',
    dueDate: '2026-01-20',
    createdAt: '2026-01-05T09:00:00.000Z',
  },
  {
    id: 'task-2',
    title: 'Заказать гидравлику',
    status: 'in_progress',
    dueDate: '2026-02-10',
    createdAt: '2026-01-08T10:00:00.000Z',
  },
  {
    id: 'task-3',
    title: 'Собрать опытный образец',
    status: 'planned',
    dueDate: '2026-03-01',
    createdAt: '2026-01-09T11:00:00.000Z',
  },
];

export class TaskStore {
  private readonly tasks = new Map<string, Task>();

  constructor(initialTasks: Task[] = seedTasks) {
    initialTasks.forEach(task => this.tasks.set(task.id, task));
  }

  list(status?: TaskStatus): Task[] {
    const tasks = Array.from(this.tasks.values());
    return status ? tasks.filter(task => task.status === status) : tasks;
  }

  get(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  create(input: TaskInput): Task {
    const task: Task = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.tasks.set(task.id, task);
    return task;
  }

  updateStatus(id: string, status: TaskStatus): Task | undefined {
    const existing = this.tasks.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Task = { ...existing, status };
    this.tasks.set(id, updated);
    return updated;
  }
}
