import { describe, expect, it } from 'vitest'
import { parseBackup, serializeBackup } from './backup.ts'
import type { LoadedState } from './types.ts'

const state: LoadedState = {
  activeListId: 'tasks',
  settings: { theme: 'dark', sortMode: 'manual', dueSoonDays: 5 },
  lists: [
    { id: 'tasks', name: 'Tasks', order: 1, createdAt: 1 },
    { id: 'errands', name: 'Errands', order: 2, createdAt: 2 },
  ],
  tasks: [
    {
      id: 't1',
      listId: 'tasks',
      title: 'Pay rent',
      dueDate: '2026-11-20',
      dueTime: '09:00',
      repeat: { kind: 'monthly' },
      completed: false,
      completedAt: null,
      order: 1000,
      createdAt: 3,
      updatedAt: 4,
    },
  ],
}

describe('backup', () => {
  it('round-trips lists, order, and the due-soon setting', () => {
    const parsed = parseBackup(serializeBackup(state, new Date('2026-11-21T12:00:00.000Z')))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.backup.settings).toEqual(state.settings)
    expect(parsed.backup.activeListId).toBe('tasks')
    expect(parsed.backup.tasks[0]?.order).toBe(1000)
    expect(parsed.backup.tasks[0]?.repeat).toEqual({ kind: 'monthly' })
    expect(JSON.parse(serializeBackup(state)).settings.dueSoonDays).toBe(5)
  })

  it('defaults a missing due-soon window to 2 days', () => {
    const parsed = parseBackup(
      JSON.stringify({
        version: 1,
        lists: [{ id: 'tasks', name: 'Tasks', order: 1, createdAt: 1 }],
        tasks: [],
      }),
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.backup.settings.dueSoonDays).toBe(2)
  })

  it('rejects a due-soon value that is not one of the choices', () => {
    const parsed = parseBackup(
      JSON.stringify({
        version: 1,
        settings: { dueSoonDays: 4 },
        lists: [{ id: 'tasks', name: 'Tasks', order: 1, createdAt: 1 }],
        tasks: [],
      }),
    )
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.error).toMatch(/Due soon/)
  })

  it('rejects junk and unknown versions', () => {
    expect(parseBackup('nope').ok).toBe(false)
    expect(parseBackup('{"version":2,"lists":[],"tasks":[]}').ok).toBe(false)
    expect(parseBackup('{"version":1,"lists":[],"tasks":[]}').ok).toBe(false)
  })
})
