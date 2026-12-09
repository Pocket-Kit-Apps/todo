import { dueStatus, parseISODate } from './dates.ts'
import type { DueStatus, Settings, Task } from './types.ts'

function statusRank(status: DueStatus): number {
  switch (status) {
    case 'overdue':
      return 0
    case 'today':
      return 1
    case 'soon':
      return 2
    case 'later':
      return 3
    case 'none':
      return 4
    default: {
      const never: never = status
      return never
    }
  }
}

function dueSortKey(task: Task): number {
  if (!task.dueDate) return Number.POSITIVE_INFINITY
  const date = parseISODate(task.dueDate)
  if (!date) return Number.POSITIVE_INFINITY
  const match = task.dueTime ? /^(\d{2}):(\d{2})$/.exec(task.dueTime) : null
  if (!match) return date.getTime()
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number(match[1]),
    Number(match[2]),
  ).getTime()
}

export function sortActiveTasks(tasks: Task[], settings: Settings, now: Date): Task[] {
  const copy = tasks.slice()
  if (settings.sortMode === 'manual') {
    copy.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
    return copy
  }
  copy.sort((a, b) => {
    const rankA = statusRank(dueStatus(a.dueDate, a.dueTime, now, settings.dueSoonDays))
    const rankB = statusRank(dueStatus(b.dueDate, b.dueTime, now, settings.dueSoonDays))
    if (rankA !== rankB) return rankA - rankB
    const timeA = dueSortKey(a)
    const timeB = dueSortKey(b)
    if (timeA !== timeB) return timeA - timeB
    return a.order - b.order
  })
  return copy
}
