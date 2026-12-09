import { openDB, type IDBPDatabase } from 'idb'
import { coerceSettings } from './backup.ts'
import { defaultSettings, type LoadedState, type Task, type TaskList } from './types.ts'

const DB_NAME = 'todo'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase> | null = null

function getDB(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('lists')) db.createObjectStore('lists', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('tasks')) db.createObjectStore('tasks', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')
      },
    })
  }
  return dbPromise
}

function seedLists(now: number): TaskList[] {
  return [{ id: crypto.randomUUID(), name: 'Tasks', order: 1000, createdAt: now }]
}

export async function loadState(): Promise<LoadedState> {
  const db = await getDB()
  const tx = db.transaction(['lists', 'tasks', 'meta'], 'readwrite')
  let lists = (await tx.objectStore('lists').getAll()) as TaskList[]
  if (lists.length === 0) {
    lists = seedLists(Date.now())
    for (const list of lists) await tx.objectStore('lists').put(list)
    await tx.objectStore('meta').put(defaultSettings, 'settings')
    await tx.objectStore('meta').put(lists[0]?.id, 'activeListId')
  }
  const tasks = (await tx.objectStore('tasks').getAll()) as Task[]
  const settings = coerceSettings(await tx.objectStore('meta').get('settings'))
  const storedActive = await tx.objectStore('meta').get('activeListId')
  await tx.done
  const ordered = lists.slice().sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
  const activeListId =
    typeof storedActive === 'string' && ordered.some((list) => list.id === storedActive)
      ? storedActive
      : (ordered[0]?.id ?? '')
  if (!activeListId) throw new Error('No lists are stored on this phone.')
  return { lists: ordered, tasks, settings, activeListId }
}

export async function writeState(state: LoadedState): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['lists', 'tasks', 'meta'], 'readwrite')
  await tx.objectStore('lists').clear()
  await tx.objectStore('tasks').clear()
  for (const list of state.lists) await tx.objectStore('lists').put(list)
  for (const task of state.tasks) await tx.objectStore('tasks').put(task)
  await tx.objectStore('meta').put(state.settings, 'settings')
  await tx.objectStore('meta').put(state.activeListId, 'activeListId')
  await tx.done
}
