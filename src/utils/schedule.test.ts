import { describe, expect, it } from 'vitest'
import type { AttendanceSession } from '../types'
import { rescheduleLesson } from './schedule'

const session = (id: string, date: string, lessonNumber: number, weekday?: AttendanceSession['weekday'], attendance: AttendanceSession['attendance'] = {}): AttendanceSession => ({ id, date, lessonNumber, weekday, attendance })

describe('rescheduleLesson', () => {
  it('moves the selected lesson and all following lessons to the next configured weekdays', () => {
    const lessons = [
      session('lesson-1', '2026-12-01', 1, 'terca'),
      session('lesson-2', '2026-12-03', 2, 'quinta'),
      session('lesson-3', '2026-12-08', 3, 'terca'),
      session('lesson-4', '2026-12-10', 4, 'quinta'),
      session('lesson-5', '2026-12-15', 5, 'terca'),
      session('lesson-6', '2026-12-17', 6, 'quinta'),
      session('lesson-7', '2026-12-22', 7, 'terca'),
      session('lesson-8', '2026-12-24', 8, 'quinta'),
      session('lesson-9', '2026-12-29', 9, 'terca'),
      session('lesson-10', '2026-12-31', 10, 'quinta'),
      session('lesson-11', '2027-01-05', 11, 'terca'),
      session('lesson-12', '2027-01-07', 12, 'quinta'),
      session('lesson-13', '2027-01-12', 13, 'terca'),
      session('lesson-14', '2027-01-14', 14, 'quinta'),
    ]

    const result = rescheduleLesson(lessons, 'lesson-10', '2027-01-07', ['terca', 'quinta'])

    expect(result?.lessons.slice(9).map(({ id, date, lessonNumber }) => [id, date, lessonNumber])).toEqual([
      ['lesson-10', '2027-01-07', 10],
      ['lesson-11', '2027-01-12', 11],
      ['lesson-12', '2027-01-14', 12],
      ['lesson-13', '2027-01-19', 13],
      ['lesson-14', '2027-01-21', 14],
    ])
    expect(result?.lessons.slice(0, 9).map(({ date }) => date)).toEqual(lessons.slice(0, 9).map(({ date }) => date))
    expect(result?.shiftedSessions.map(({ id, date, lessonNumber }) => [id, date, lessonNumber])).toEqual([
      ['lesson-10', '2027-01-07', 10],
      ['lesson-11', '2027-01-12', 11],
      ['lesson-12', '2027-01-14', 12],
      ['lesson-13', '2027-01-19', 13],
      ['lesson-14', '2027-01-21', 14],
    ])
  })

  it('skips a national holiday while continuing the weekday sequence', () => {
    const lessons = [session('source', '2026-12-29', 1, 'terca'), session('next', '2027-01-08', 2, 'sexta')]

    const result = rescheduleLesson(lessons, 'source', '2026-12-31', ['sexta'])

    expect(result?.lessons.map(({ date }) => date)).toEqual(['2026-12-31', '2027-01-08'])
    expect(result?.lessons[1].holidayAdjusted).toBe(true)
  })

  it('does not reschedule if the selected or a following lesson has attendance', () => {
    const sourceWithAttendance = [session('source', '2026-12-29', 1, 'terca', { student: 'falta' })]
    const followingWithAttendance = [session('source', '2026-12-29', 1, 'terca'), session('next', '2026-12-31', 2, 'quinta', { student: 'presente' })]

    expect(rescheduleLesson(sourceWithAttendance, 'source', '2026-12-31', ['terca', 'quinta'])).toBeUndefined()
    expect(rescheduleLesson(followingWithAttendance, 'source', '2026-12-31', ['terca', 'quinta'])).toBeUndefined()
  })

  it('only shifts the selected lesson when no following lessons exist', () => {
    const lessons = [session('first', '2026-12-29', 1, 'terca'), session('source', '2026-12-31', 2, 'quinta')]

    const result = rescheduleLesson(lessons, 'source', '2027-01-05', ['terca', 'quinta'])

    expect(result?.lessons.map(({ id, date }) => [id, date])).toEqual([
      ['first', '2026-12-29'],
      ['source', '2027-01-05'],
    ])
  })
})
