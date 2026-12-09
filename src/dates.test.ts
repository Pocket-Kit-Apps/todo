import { describe, expect, it } from 'vitest'
import {
  diffDays,
  dueStatus,
  formatFutureDay,
  formatTime,
  nextDueDate,
  whenParts,
} from './dates.ts'

const now = new Date(2026, 10, 21, 15, 0, 0)

describe('due status', () => {
  it('marks overdue, today, soon, and later from the calendar', () => {
    expect(dueStatus('2026-11-20', null, now, 2)).toBe('overdue')
    expect(dueStatus('2026-11-21', null, now, 2)).toBe('today')
    expect(dueStatus('2026-11-22', null, now, 2)).toBe('soon')
    expect(dueStatus('2026-11-23', null, now, 2)).toBe('soon')
    expect(dueStatus('2026-11-24', null, now, 2)).toBe('later')
    expect(dueStatus(null, null, now, 2)).toBe('none')
  })

  it('lets a time on the due date push today into overdue', () => {
    expect(dueStatus('2026-11-21', '14:00', now, 2)).toBe('overdue')
    expect(dueStatus('2026-11-21', '18:00', now, 2)).toBe('today')
    expect(dueStatus('2026-11-22', '08:00', now, 2)).toBe('soon')
  })

  it('follows the due-soon window, including off', () => {
    expect(dueStatus('2026-11-22', null, now, 1)).toBe('soon')
    expect(dueStatus('2026-11-23', null, now, 1)).toBe('later')
    expect(dueStatus('2026-11-24', null, now, 0)).toBe('later')
    expect(dueStatus('2026-11-22', null, now, 0)).toBe('later')
    expect(dueStatus('2026-11-28', null, now, 7)).toBe('soon')
    expect(dueStatus('2026-11-29', null, now, 7)).toBe('later')
  })
})

describe('next due date', () => {
  it('schedules the next daily, weekly, and custom occurrence after today', () => {
    expect(nextDueDate('2026-11-21', { kind: 'daily' }, now)).toBe('2026-11-22')
    expect(nextDueDate('2026-11-18', { kind: 'daily' }, now)).toBe('2026-11-22')
    expect(nextDueDate('2026-11-28', { kind: 'daily' }, now)).toBe('2026-11-29')
    expect(nextDueDate(null, { kind: 'daily' }, now)).toBe('2026-11-22')
    expect(nextDueDate('2026-11-11', { kind: 'weekly' }, now)).toBe('2026-11-25')
    expect(nextDueDate('2026-11-11', { kind: 'everyN', interval: 3 }, now)).toBe('2026-11-23')
  })

  it('clamps monthly dates and keeps the original day when the month allows it', () => {
    expect(nextDueDate('2026-01-31', { kind: 'monthly' }, new Date(2026, 0, 31, 9))).toBe('2026-02-28')
    expect(nextDueDate('2028-01-31', { kind: 'monthly' }, new Date(2028, 0, 31, 9))).toBe('2028-02-29')
    expect(nextDueDate('2026-01-31', { kind: 'monthly' }, new Date(2026, 2, 15, 9))).toBe('2026-03-31')
    expect(nextDueDate('2026-03-31', { kind: 'monthly' }, new Date(2026, 2, 31, 9))).toBe('2026-04-30')
  })
})

describe('labels', () => {
  it('formats times and due copy', () => {
    expect(formatTime('00:05')).toBe('12:05 AM')
    expect(formatTime('12:00')).toBe('12:00 PM')
    expect(formatTime('15:30')).toBe('3:30 PM')
    expect(whenParts('2026-11-20', '15:00', now, 'overdue')).toEqual({
      pill: 'Overdue',
      detail: 'Yesterday · 3:00 PM',
    })
    expect(whenParts('2026-11-21', '18:00', now, 'today')).toEqual({ pill: 'Today', detail: '6:00 PM' })
    expect(whenParts('2026-11-22', null, now, 'soon')).toEqual({ pill: 'Soon', detail: 'Tomorrow' })
    expect(whenParts('2026-11-24', null, now, 'later')).toEqual({ pill: null, detail: 'Tue, Nov 24' })
    expect(formatFutureDay('2026-11-22', now)).toBe('tomorrow')
  })

  it('counts calendar days across a daylight-saving change', () => {
    expect(diffDays(new Date(2026, 2, 8, 12), new Date(2026, 2, 9, 12))).toBe(1)
  })
})
