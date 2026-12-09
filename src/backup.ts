import type { LoadedState, Repeat, Settings, Task, TaskList } from './types.ts'
import { defaultSettings, isSoonDays } from './types.ts'
import { parseISODate } from './dates.ts'

export type Backup = {
  version: 1
  exportedAt: string
  app: 'todo'
  settings: Settings
  activeListId: string | null
  lists: TaskList[]
  tasks: Task[]
}

export type BackupResult = { ok: true; backup: Backup } | { ok: false; error: string }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function coerceSettings(value: unknown): Settings {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const theme = record.theme === 'light' || record.theme === 'dark' || record.theme === 'system' ? record.theme : 'system'
  const sortMode = record.sortMode === 'due' ? 'due' : 'manual'
  const dueSoonDays = isSoonDays(record.dueSoonDays) ? record.dueSoonDays : defaultSettings.dueSoonDays
  return { theme, sortMode, dueSoonDays }
}

function parseRepeat(value: unknown): Repeat | null {
  if (!value || typeof value !== 'object') return null
  const kind = (value as { kind?: unknown }).kind
  if (kind === 'none' || kind === 'daily' || kind === 'weekly' || kind === 'monthly') return { kind }
  if (kind === 'everyN') {
    const interval = (value as { interval?: unknown }).interval
    if (typeof interval !== 'number' || !Number.isInteger(interval) || interval < 1 || interval > 365) return null
    return { kind: 'everyN', interval }
  }
  return null
}

function fail(error: string): BackupResult {
  return { ok: false, error }
}

export function serializeBackup(state: LoadedState, now = new Date()): string {
  const lists = state.lists.slice().sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
  const tasks = state.tasks
    .slice()
    .sort((a, b) => a.listId.localeCompare(b.listId) || a.order - b.order || a.createdAt - b.createdAt)
  const backup: Backup = {
    version: 1,
    exportedAt: now.toISOString(),
    app: 'todo',
    settings: state.settings,
    activeListId: state.activeListId,
    lists,
    tasks,
  }
  return JSON.stringify(backup, null, 2)
}

export function parseBackup(text: string): BackupResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail("That file isn't valid JSON.")
  }
  if (!data || typeof data !== 'object') return fail('That file is not a todo backup.')
  const record = data as Record<string, unknown>
  if (record.version !== 1) return fail('This backup is from an unknown version.')
  if (record.app !== undefined && record.app !== 'todo') return fail('This file is not a todo backup.')

  if (record.settings !== undefined) {
    const settingsRecord =
      record.settings && typeof record.settings === 'object' ? (record.settings as Record<string, unknown>) : null
    if (!settingsRecord) return fail('Settings in the backup are unreadable.')
    if (
      settingsRecord.theme !== undefined &&
      settingsRecord.theme !== 'light' &&
      settingsRecord.theme !== 'dark' &&
      settingsRecord.theme !== 'system'
    ) {
      return fail('Theme in the backup must be light, dark, or system.')
    }
    if (settingsRecord.sortMode !== undefined && settingsRecord.sortMode !== 'manual' && settingsRecord.sortMode !== 'due') {
      return fail('Sort mode in the backup must be manual or due.')
    }
    if (settingsRecord.dueSoonDays !== undefined && !isSoonDays(settingsRecord.dueSoonDays)) {
      return fail('Due soon must be off, 1, 2, 3, 5, or 7 days.')
    }
  }

  if (!Array.isArray(record.lists) || record.lists.length === 0) return fail('The backup has no lists.')
  const lists: TaskList[] = []
  const listIds = new Set<string>()
  for (const item of record.lists) {
    if (!item || typeof item !== 'object') return fail('A list in the backup is unreadable.')
    const list = item as Record<string, unknown>
    if (typeof list.id !== 'string' || list.id.length === 0 || list.id.length > 80) return fail('A list is missing an id.')
    if (listIds.has(list.id)) return fail('The backup has two lists with the same id.')
    if (typeof list.name !== 'string' || list.name.trim().length === 0 || list.name.trim().length > 80) {
      return fail('A list needs a name.')
    }
    if (typeof list.order !== 'number' || !Number.isFinite(list.order)) return fail('A list has a bad order.')
    const createdAt = typeof list.createdAt === 'number' && Number.isFinite(list.createdAt) ? list.createdAt : Date.now()
    listIds.add(list.id)
    lists.push({ id: list.id, name: list.name.trim(), order: list.order, createdAt })
  }

  if (!Array.isArray(record.tasks)) return fail('Tasks in the backup are unreadable.')
  const tasks: Task[] = []
  const taskIds = new Set<string>()
  for (const item of record.tasks) {
    if (!item || typeof item !== 'object') return fail('A task in the backup is unreadable.')
    const task = item as Record<string, unknown>
    if (typeof task.id !== 'string' || task.id.length === 0 || task.id.length > 80) return fail('A task is missing an id.')
    if (taskIds.has(task.id)) return fail('The backup has two tasks with the same id.')
    if (typeof task.listId !== 'string' || !listIds.has(task.listId)) {
      return fail("A task points at a list that isn't in the backup.")
    }
    if (typeof task.title !== 'string' || task.title.trim().length === 0 || task.title.trim().length > 280) {
      return fail('A task needs a title.')
    }
    if (task.dueDate !== null && (typeof task.dueDate !== 'string' || !DATE_RE.test(task.dueDate) || !parseISODate(task.dueDate))) {
      return fail('A task has a bad due date.')
    }
    if (task.dueTime !== null && (typeof task.dueTime !== 'string' || !TIME_RE.test(task.dueTime))) {
      return fail('A task has a bad due time.')
    }
    const repeat = parseRepeat(task.repeat)
    if (!repeat) return fail('A task has a bad repeat rule.')
    if (typeof task.completed !== 'boolean') return fail('A task is missing its completed flag.')
    if (typeof task.order !== 'number' || !Number.isFinite(task.order)) return fail('A task has a bad order.')
    const createdAt = typeof task.createdAt === 'number' && Number.isFinite(task.createdAt) ? task.createdAt : Date.now()
    const updatedAt = typeof task.updatedAt === 'number' && Number.isFinite(task.updatedAt) ? task.updatedAt : createdAt
    const completedAt =
      task.completed && typeof task.completedAt === 'number' && Number.isFinite(task.completedAt)
        ? task.completedAt
        : task.completed
          ? updatedAt
          : null
    taskIds.add(task.id)
    tasks.push({
      id: task.id,
      listId: task.listId,
      title: task.title.trim(),
      dueDate: task.dueDate,
      dueTime: task.dueDate ? task.dueTime : null,
      repeat,
      completed: task.completed,
      completedAt,
      order: task.order,
      createdAt,
      updatedAt,
    })
  }

  const settings = coerceSettings(record.settings)
  const activeListId = typeof record.activeListId === 'string' && listIds.has(record.activeListId) ? record.activeListId : null
  return {
    ok: true,
    backup: {
      version: 1,
      exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
      app: 'todo',
      settings,
      activeListId,
      lists,
      tasks,
    },
  }
}
