import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { loadState, writeState } from './db.ts'
import { nextDueDate } from './dates.ts'
import { sortActiveTasks } from './tasks.ts'
import { applyTheme, watchSystemTheme } from './theme.ts'
import type { Backup } from './backup.ts'
import type { LoadedState, Settings, Task, TaskList } from './types.ts'

export type TaskPatch = Partial<Pick<Task, 'title' | 'dueDate' | 'dueTime' | 'repeat'>>

type CompleteResult = { task: Task; spawned: Task | null }

type TodoStore = {
  ready: boolean
  error: string | null
  saveError: string | null
  now: Date
  lists: TaskList[]
  tasks: Task[]
  settings: Settings
  activeListId: string | null
  activeList: TaskList | null
  activeTasks: Task[]
  completedTasks: Task[]
  addTask: (title: string) => void
  updateTask: (id: string, patch: TaskPatch) => void
  toggleComplete: (id: string) => CompleteResult | null
  deleteTask: (id: string) => Task | null
  insertTask: (task: Task) => void
  restoreTask: (id: string) => void
  clearCompleted: (listId: string) => void
  reorderActive: (listId: string, ids: string[]) => void
  addList: (name: string) => string | null
  renameList: (id: string, name: string) => void
  deleteList: (id: string) => void
  setActiveList: (id: string) => void
  updateSettings: (patch: Partial<Settings>) => void
  replaceAll: (backup: Backup) => void
}

const TodoContext = createContext<TodoStore | null>(null)

export function TodoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LoadedState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const stateRef = useRef<LoadedState | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())

  const enqueuePersist = useCallback((snapshot: LoadedState) => {
    queue.current = queue.current
      .catch(() => undefined)
      .then(async () => {
        await writeState(snapshot)
        setSaveError(null)
      })
      .catch((reason: unknown) => {
        const message = reason instanceof Error ? reason.message : 'Could not save'
        setSaveError(message)
      })
  }, [])

  const mutate = useCallback(
    (recipe: (current: LoadedState) => LoadedState) => {
      const current = stateRef.current
      if (!current) return
      const next = recipe(current)
      stateRef.current = next
      setState(next)
      enqueuePersist(next)
    },
    [enqueuePersist],
  )

  useEffect(() => {
    let cancel = false
    loadState()
      .then((loaded) => {
        if (cancel) return
        stateRef.current = loaded
        setState(loaded)
        applyTheme(loaded.settings.theme)
      })
      .catch((reason: unknown) => {
        if (cancel) return
        const detail = reason instanceof Error ? reason.message : 'Unknown storage error'
        setError(detail)
      })
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => watchSystemTheme(() => stateRef.current?.settings.theme ?? 'system'), [])

  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = window.setInterval(tick, 30_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const lists = useMemo(
    () => (state ? state.lists.slice().sort((a, b) => a.order - b.order || a.createdAt - b.createdAt) : []),
    [state],
  )

  const activeTasks = useMemo(() => {
    if (!state) return []
    return sortActiveTasks(
      state.tasks.filter((task) => task.listId === state.activeListId && !task.completed),
      state.settings,
      now,
    )
  }, [now, state])

  const completedTasks = useMemo(() => {
    if (!state) return []
    return state.tasks
      .filter((task) => task.listId === state.activeListId && task.completed)
      .slice()
      .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
  }, [state])

  const addTask = useCallback(
    (title: string) => {
      const clean = title.trim().slice(0, 280)
      if (!clean) return
      mutate((current) => {
        const siblings = current.tasks.filter((task) => task.listId === current.activeListId)
        const maxOrder = siblings.reduce((max, task) => Math.max(max, task.order), 0)
        const nowMs = Date.now()
        const task: Task = {
          id: crypto.randomUUID(),
          listId: current.activeListId,
          title: clean,
          dueDate: null,
          dueTime: null,
          repeat: { kind: 'none' },
          completed: false,
          completedAt: null,
          order: maxOrder + 1000,
          createdAt: nowMs,
          updatedAt: nowMs,
        }
        return { ...current, tasks: [...current.tasks, task] }
      })
    },
    [mutate],
  )

  const updateTask = useCallback(
    (id: string, patch: TaskPatch) => {
      mutate((current) => ({
        ...current,
        tasks: current.tasks.map((task) => {
          if (task.id !== id) return task
          const next: Task = { ...task, ...patch, updatedAt: Date.now() }
          if (patch.title !== undefined) {
            const clean = patch.title.trim().slice(0, 280)
            if (!clean) return task
            next.title = clean
          }
          if (patch.dueDate === null) next.dueTime = null
          if (!next.dueDate) next.dueTime = null
          return next
        }),
      }))
    },
    [mutate],
  )

  const toggleComplete = useCallback(
    (id: string): CompleteResult | null => {
      const current = stateRef.current
      if (!current) return null
      const task = current.tasks.find((item) => item.id === id)
      if (!task || task.completed) return null
      const nowMs = Date.now()
      let spawned: Task | null = null
      if (task.repeat.kind !== 'none') {
        spawned = {
          id: crypto.randomUUID(),
          listId: task.listId,
          title: task.title,
          dueDate: nextDueDate(task.dueDate, task.repeat, new Date(nowMs)),
          dueTime: task.dueTime,
          repeat: task.repeat,
          completed: false,
          completedAt: null,
          order: task.order,
          createdAt: nowMs,
          updatedAt: nowMs,
        }
      }
      const completed: Task = { ...task, completed: true, completedAt: nowMs, updatedAt: nowMs }
      mutate((snapshot) => ({
        ...snapshot,
        tasks: [...snapshot.tasks.map((item) => (item.id === id ? completed : item)), ...(spawned ? [spawned] : [])],
      }))
      return { task, spawned }
    },
    [mutate],
  )

  const deleteTask = useCallback(
    (id: string): Task | null => {
      const task = stateRef.current?.tasks.find((item) => item.id === id) ?? null
      if (!task) return null
      mutate((current) => ({ ...current, tasks: current.tasks.filter((item) => item.id !== id) }))
      return task
    },
    [mutate],
  )

  const insertTask = useCallback(
    (task: Task) => {
      mutate((current) => {
        if (current.tasks.some((item) => item.id === task.id)) return current
        if (!current.lists.some((list) => list.id === task.listId)) return current
        return { ...current, tasks: [...current.tasks, task] }
      })
    },
    [mutate],
  )

  const restoreTask = useCallback(
    (id: string) => {
      mutate((current) => {
        const task = current.tasks.find((item) => item.id === id)
        if (!task || !task.completed) return current
        const active = current.tasks.filter((item) => item.listId === task.listId && !item.completed)
        const minOrder = active.reduce((min, item) => Math.min(min, item.order), 0)
        const nowMs = Date.now()
        return {
          ...current,
          tasks: current.tasks.map((item) =>
            item.id === id
              ? { ...item, completed: false, completedAt: null, order: minOrder - 1000, updatedAt: nowMs }
              : item,
          ),
        }
      })
    },
    [mutate],
  )

  const clearCompleted = useCallback(
    (listId: string) => {
      mutate((current) => ({
        ...current,
        tasks: current.tasks.filter((task) => !(task.listId === listId && task.completed)),
      }))
    },
    [mutate],
  )

  const reorderActive = useCallback(
    (listId: string, ids: string[]) => {
      const rank = new Map(ids.map((id, index) => [id, (index + 1) * 1000]))
      mutate((current) => ({
        ...current,
        tasks: current.tasks.map((task) => {
          const order = rank.get(task.id)
          if (order === undefined || task.listId !== listId) return task
          return { ...task, order }
        }),
      }))
    },
    [mutate],
  )

  const addList = useCallback(
    (name: string): string | null => {
      const clean = name.trim().slice(0, 80)
      if (!clean) return null
      const id = crypto.randomUUID()
      mutate((current) => {
        const maxOrder = current.lists.reduce((max, list) => Math.max(max, list.order), 0)
        const list: TaskList = { id, name: clean, order: maxOrder + 1000, createdAt: Date.now() }
        return { ...current, lists: [...current.lists, list], activeListId: id }
      })
      return id
    },
    [mutate],
  )

  const renameList = useCallback(
    (id: string, name: string) => {
      const clean = name.trim().slice(0, 80)
      if (!clean) return
      mutate((current) => ({
        ...current,
        lists: current.lists.map((list) => (list.id === id ? { ...list, name: clean } : list)),
      }))
    },
    [mutate],
  )

  const deleteList = useCallback(
    (id: string) => {
      mutate((current) => {
        if (current.lists.length <= 1) return current
        const nextLists = current.lists.filter((list) => list.id !== id)
        const ordered = nextLists.slice().sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
        const fallback = ordered[0]
        if (!fallback) return current
        const activeListId = current.activeListId === id ? fallback.id : current.activeListId
        return {
          ...current,
          lists: nextLists,
          tasks: current.tasks.filter((task) => task.listId !== id),
          activeListId,
        }
      })
    },
    [mutate],
  )

  const setActiveList = useCallback(
    (id: string) => {
      mutate((current) => (current.lists.some((list) => list.id === id) ? { ...current, activeListId: id } : current))
    },
    [mutate],
  )

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      mutate((current) => {
        const settings = { ...current.settings, ...patch }
        if (patch.theme) applyTheme(patch.theme)
        return { ...current, settings }
      })
    },
    [mutate],
  )

  const replaceAll = useCallback(
    (backup: Backup) => {
      const ordered = backup.lists.slice().sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
      const preferred = ordered.find((list) => list.id === backup.activeListId) ?? ordered[0]
      if (!preferred) return
      mutate(() => ({
        lists: backup.lists,
        tasks: backup.tasks,
        settings: backup.settings,
        activeListId: preferred.id,
      }))
      applyTheme(backup.settings.theme)
    },
    [mutate],
  )

  const activeList = lists.find((list) => list.id === state?.activeListId) ?? null

  const value: TodoStore = {
    ready: state !== null,
    error,
    saveError,
    now,
    lists,
    tasks: state?.tasks ?? [],
    settings: state?.settings ?? { theme: 'system', sortMode: 'manual', dueSoonDays: 2 },
    activeListId: state?.activeListId ?? null,
    activeList,
    activeTasks,
    completedTasks,
    addTask,
    updateTask,
    toggleComplete,
    deleteTask,
    insertTask,
    restoreTask,
    clearCompleted,
    reorderActive,
    addList,
    renameList,
    deleteList,
    setActiveList,
    updateSettings,
    replaceAll,
  }

  return <TodoContext.Provider value={value}>{children}</TodoContext.Provider>
}

export function useTodo(): TodoStore {
  const value = useContext(TodoContext)
  if (!value) throw new Error('useTodo must be used inside TodoProvider')
  return value
}
