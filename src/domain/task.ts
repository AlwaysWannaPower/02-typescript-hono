export type TaskStatus = 'planned' | 'in_progress' | 'done' | 'blocked';

export type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  createdAt: string;
};

export type TaskInput = {
  title: string;
  status: TaskStatus;
  dueDate: string | null;
};

export type ValidationResult =
  | { ok: true; value: TaskInput }
  | { ok: false; errors: string[] };

const STATUSES: TaskStatus[] = [
  'planned',
  'in_progress',
  'done',
  'blocked',
];

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && STATUSES.includes(value as TaskStatus);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

export function validateTaskInput(value: unknown): ValidationResult {
  if (!isRecord(value)) {
    return { ok: false, errors: ['Body must be a JSON object'] };
  }

  const errors: string[] = [];
  const title = typeof value.title === 'string' ? value.title.trim() : '';

  if (title.length < 3) {
    errors.push('title must contain at least 3 characters');
  }
  if (title.length > 120) {
    errors.push('title must be shorter than 120 characters');
  }

  const status = value.status ?? 'planned';
  if (!isTaskStatus(status)) {
    errors.push(
      'status must be one of: planned, in_progress, done, blocked',
    );
  }

  let dueDate: string | null = null;
  if (value.dueDate !== undefined && value.dueDate !== null) {
    if (typeof value.dueDate !== 'string' || !isValidDate(value.dueDate)) {
      errors.push('dueDate must use YYYY-MM-DD format');
    } else {
      dueDate = value.dueDate;
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      title,
      status: status as TaskStatus,
      dueDate,
    },
  };
}
