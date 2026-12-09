import type { DueStatus, Repeat, SoonDays } from './types.ts'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function addMonths(date: Date, months: number, anchorDay: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  return new Date(target.getFullYear(), target.getMonth(), Math.min(anchorDay, lastDay))
}

export function diffDays(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000)
}

export function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

export function formatISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function formatTime(value: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return value
  const hours = Number(match[1])
  const minutes = match[2]
  const suffix = hours >= 12 ? 'PM' : 'AM'
  const hour12 = hours % 12 || 12
  return `${hour12}:${minutes} ${suffix}`
}

function timePassed(date: Date, dueTime: string, now: Date): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(dueTime)
  if (!match) return false
  const dueAt = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number(match[1]),
    Number(match[2]),
    0,
    0,
  )
  return dueAt.getTime() < now.getTime()
}

export function dueStatus(
  dueDate: string | null,
  dueTime: string | null,
  now: Date,
  soonDays: SoonDays,
): DueStatus {
  if (!dueDate) return 'none'
  const date = parseISODate(dueDate)
  if (!date) return 'none'
  const dayDiff = diffDays(now, date)
  if (dayDiff < 0) return 'overdue'
  if (dayDiff === 0) {
    if (dueTime && timePassed(date, dueTime, now)) return 'overdue'
    return 'today'
  }
  if (soonDays > 0 && dayDiff <= soonDays) return 'soon'
  return 'later'
}

function intervalDays(repeat: Repeat): number {
  switch (repeat.kind) {
    case 'none':
      return 0
    case 'daily':
      return 1
    case 'weekly':
      return 7
    case 'monthly':
      return 0
    case 'everyN':
      return Math.min(365, Math.max(1, Math.floor(repeat.interval)))
    default: {
      const never: never = repeat
      return never
    }
  }
}

/** Next due date strictly after today, keeping the repeat's phase. */
export function nextDueDate(dueDate: string | null, repeat: Repeat, now: Date): string {
  if (repeat.kind === 'none') throw new Error('Task does not repeat')
  const base = (dueDate && parseISODate(dueDate)) || startOfDay(now)
  const tomorrow = addDays(startOfDay(now), 1)
  if (repeat.kind === 'monthly') {
    const anchorDay = base.getDate()
    let cursor = base
    for (let step = 0; step < 2400; step += 1) {
      cursor = addMonths(cursor, 1, anchorDay)
      if (cursor.getTime() >= tomorrow.getTime()) return formatISODate(cursor)
    }
    return formatISODate(addMonths(startOfDay(now), 1, anchorDay))
  }
  const interval = intervalDays(repeat)
  let next = addDays(base, interval)
  if (next.getTime() < tomorrow.getTime()) {
    const gap = diffDays(next, tomorrow)
    const steps = Math.ceil(gap / interval)
    next = addDays(next, steps * interval)
  }
  return formatISODate(next)
}

function formatCalendarDay(date: Date, now: Date): string {
  const diff = diffDays(now, date)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const base = `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`
  if (date.getFullYear() !== now.getFullYear()) return `${base}, ${date.getFullYear()}`
  return base
}

export function whenParts(
  dueDate: string | null,
  dueTime: string | null,
  now: Date,
  status: DueStatus,
): { pill: 'Overdue' | 'Today' | 'Soon' | null; detail: string } {
  if (!dueDate || status === 'none') return { pill: null, detail: '' }
  const date = parseISODate(dueDate)
  if (!date) return { pill: null, detail: '' }
  const day = formatCalendarDay(date, now)
  const time = dueTime ? formatTime(dueTime) : ''
  const diff = diffDays(now, date)
  const pill = status === 'overdue' ? 'Overdue' : status === 'today' ? 'Today' : status === 'soon' ? 'Soon' : null
  let detail = ''
  if (status === 'today' || (status === 'overdue' && diff === 0)) detail = time
  else if (time) detail = `${day} · ${time}`
  else detail = day
  return { pill, detail }
}

export function formatFutureDay(dueDate: string, now: Date): string {
  const date = parseISODate(dueDate)
  if (!date) return dueDate
  const diff = diffDays(now, date)
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  const base = `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`
  if (date.getFullYear() !== now.getFullYear()) return `${base}, ${date.getFullYear()}`
  return base
}

export function repeatLabel(repeat: Repeat): string | null {
  switch (repeat.kind) {
    case 'none':
      return null
    case 'daily':
      return 'Daily'
    case 'weekly':
      return 'Weekly'
    case 'monthly':
      return 'Monthly'
    case 'everyN':
      return repeat.interval === 1 ? 'Every day' : `Every ${repeat.interval} days`
    default: {
      const never: never = repeat
      return never
    }
  }
}

export function soonHelp(days: SoonDays): string {
  if (days === 0) return 'Only overdue tasks and tasks due today are highlighted.'
  if (days === 1) return 'Tasks due tomorrow are highlighted. Today and overdue stay separate.'
  return `Tasks due within ${days} days, after today, are highlighted. Today and overdue stay separate.`
}
