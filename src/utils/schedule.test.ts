import { describe, expect, it } from 'vitest'
import type { AttendanceSession } from '../types'
import { rescheduleLesson } from './schedule'

const session = (id: string, date: string, weekday?: AttendanceSession['weekday'], attendance: AttendanceSession['attendance'] = {}): AttendanceSession => ({ id, date, weekday, attendance })

describe('rescheduleLesson', () => {
  it('moves an occupied lesson to its next free recurring date and renumbers the calendar', () => {
    const lessons = [
      session('source', '2026-12-14', 'segunda'),
      session('occupied', '2026-12-21', 'segunda'),
      session('already-next', '2026-12-28', 'segunda'),
      session('last', '2027-01-04', 'segunda'),
    ]

    const result = rescheduleLesson(lessons, 'source', '2026-12-21', ['segunda'])

    expect(result?.displacedSession).toEqual({ id: 'occupied', date: '2027-01-11' })
    expect(result?.lessons.map(({ id, date, lessonNumber }) => [id, date, lessonNumber])).toEqual([
      ['source', '2026-12-21', 1],
      ['already-next', '2026-12-28', 2],
      ['last', '2027-01-04', 3],
      ['occupied', '2027-01-11', 4],
    ])
  })

  it('leaves the calendar unchanged when the occupied lesson already has attendance', () => {
    const lessons = [session('source', '2026-12-14', 'segunda'), session('occupied', '2026-12-21', 'segunda', { student: 'presente' })]

    expect(rescheduleLesson(lessons, 'source', '2026-12-21', ['segunda'])).toBeUndefined()
    expect(lessons.map(({ id, date }) => [id, date])).toEqual([['source', '2026-12-14'], ['occupied', '2026-12-21']])
  })

  it('reschedules to a free date and recalculates lesson numbers without moving other dates', () => {
    const lessons = [session('first', '2026-12-14'), session('source', '2026-12-21'), session('last', '2026-12-28')]

    const result = rescheduleLesson(lessons, 'source', '2027-01-04', ['segunda'])

    expect(result?.displacedSession).toBeUndefined()
    expect(result?.lessons.map(({ id, date, lessonNumber }) => [id, date, lessonNumber])).toEqual([
      ['first', '2026-12-14', 1],
      ['last', '2026-12-28', 2],
      ['source', '2027-01-04', 3],
    ])
  })

  it('does not reschedule a lesson that already has attendance', () => {
    const lessons = [session('source', '2026-12-14', 'segunda', { student: 'falta' })]

    expect(rescheduleLesson(lessons, 'source', '2026-12-21', ['segunda'])).toBeUndefined()
  })
})
