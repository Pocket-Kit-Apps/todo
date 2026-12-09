export const SOON_OPTIONS = [0, 1, 2, 3, 5, 7] as const

export type SoonDays = (typeof SOON_OPTIONS)[number]

export type ThemeSetting = 'light' | 'dark' | 'system'

export type SortMode = 'manual' | 'due'

export type DueStatus = 'none' | 'overdue' | 'today' | 'soon' | 'later'

export type Settings = {
  theme: ThemeSetting
  sortMode: SortMode
  dueSoonDays: SoonDays
}

export const defaultSettings: Settings = {
  theme: 'system',
  sortMode: 'manual',
  dueSoonDays: 2,
}

export type Repeat =
  | { kind: 'none' }
  | { kind: 'daily' }
  | { kind: 'weekly' }
  | { kind: 'monthly' }
  | { kind: 'everyN'; interval: number }

export type TaskList = {
  id: string
  name: string
  order: number
  createdAt: number
}

export type Task = {
  id: string
  listId: string
  title: string
  dueDate: string | null
  dueTime: string | null
  repeat: Repeat
  completed: boolean
  completedAt: number | null
  order: number
  createdAt: number
  updatedAt: number
}

export type LoadedState = {
  lists: TaskList[]
  tasks: Task[]
  settings: Settings
  activeListId: string
}

export function isSoonDays(value: unknown): value is SoonDays {
  return typeof value === 'number' && (SOON_OPTIONS as readonly number[]).includes(value)
}
