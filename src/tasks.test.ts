import { describe, expect, it } from 'vitest'
import { sortActiveTasks } from './tasks.ts'
import type { Settings, Task } from './types.ts'

const now = new Date(2026, 10, 21, 12, 0, 0)

function task(patch: Partial<Task> & Pick<Task, 'title' | 'order'>): Task {
  return {
    id: patch.title,
    listId: 'tasks',
    title: patch.title,
    dueDate: patch.dueDate ?? null,
    dueTime: patch.dueTime ?? null,
    repeat: { kind: 'none' },
    completed: false,
    completedAt: null,
    order: patch.order,
    createdAt: patch.order,
    updatedAt: patch.order,
  }
}

const settings: Settings = { theme: 'system', sortMode: 'due', dueSoonDays: 2 }

describe('sortActiveTasks', () => {
  const tasks = [
    task({ title: 'none', order: 1 }),
    task({ title: 'later', order: 2, dueDate: '2026-12-01' }),
    task({ title: 'soon', order: 3, dueDate: '2026-11-23' }),
    task({ title: 'today late', order: 4, dueDate: '2026-11-21', dueTime: '18:00' }),
    task({ title: 'overdue', order: 5, dueDate: '2026-11-01' }),
    task({ title: 'today early', order: 6, dueDate: '2026-11-21', dueTime: '08:00' }),
  ]

  it('sorts by due status without being the stored order', () => {
    expect(sortActiveTasks(tasks, settings, now).map((item) => item.title)).toEqual([
      'overdue',
      'today early',
      'today late',
      'soon',
      'later',
      'none',
    ])
  })

  it('keeps manual order when that view is selected', () => {
    expect(
      sortActiveTasks(tasks, { ...settings, sortMode: 'manual' }, now).map((item) => item.title),
    ).toEqual(['none', 'later', 'soon', 'today late', 'overdue', 'today early'])
  })
})
