import type { AttendanceSession, Weekday } from '../types'

const weekdayNumber: Record<Weekday, number> = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 }

const fixedNationalHolidays: Record<string, string> = {
  '01-01': 'Confraternização Universal',
  '04-21': 'Tiradentes',
  '05-01': 'Dia Mundial do Trabalho',
  '09-07': 'Independência do Brasil',
  '10-12': 'Nossa Senhora Aparecida',
  '11-02': 'Finados',
  '11-15': 'Proclamação da República',
  '11-20': 'Dia Nacional de Zumbi e da Consciência Negra',
  '12-25': 'Natal',
}

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function dateFromKey(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

export function isValidDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return dateKey(dateFromKey(value)) === value
}

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function easterSunday(year: number) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const value = h + l - 7 * m + 114
  return new Date(year, Math.floor(value / 31) - 1, value % 31 + 1, 12)
}

export function nationalHolidayName(date: Date) {
  const key = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const fixedName = fixedNationalHolidays[key]
  if (fixedName) return fixedName
  const goodFriday = addDays(easterSunday(date.getFullYear()), -2)
  return dateKey(date) === dateKey(goodFriday) ? 'Paixão de Cristo' : undefined
}

export function generateCourseLessons(startDate: string, weekdays: Weekday[], lessonsPerWeekday: number, createId: () => string, occurrenceStarts: Partial<Record<Weekday, number>> = {}, notBefore = startDate): AttendanceSession[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !weekdays.length || !Number.isInteger(lessonsPerWeekday) || lessonsPerWeekday < 0) return []
  const start = dateFromKey(notBefore > startDate ? notBefore : startDate)
  const lanes = weekdays.map((weekday) => {
    let nextDate = new Date(start)
    const daysAhead = (weekdayNumber[weekday] - nextDate.getDay() + 7) % 7
    nextDate = addDays(nextDate, daysAhead)
    return { weekday, nextDate, occurrence: occurrenceStarts[weekday] ?? 0, holidayShifted: false }
  })
  const sessions: (AttendanceSession & { weekday: Weekday; occurrence: number })[] = []

  while (lanes.some((lane) => lane.occurrence < lessonsPerWeekday)) {
    lanes.sort((a, b) => a.nextDate.getTime() - b.nextDate.getTime())
    const lane = lanes.find((item) => item.occurrence < lessonsPerWeekday)
    if (!lane) break
    const holiday = nationalHolidayName(lane.nextDate)
    if (holiday) {
      lane.holidayShifted = true
      lane.nextDate = addDays(lane.nextDate, 7)
      continue
    }
    sessions.push({ id: createId(), date: dateKey(lane.nextDate), attendance: {}, weekday: lane.weekday, occurrence: lane.occurrence, holidayAdjusted: lane.holidayShifted })
    lane.occurrence += 1
    lane.holidayShifted = false
    lane.nextDate = addDays(lane.nextDate, 7)
  }

  return sessions.sort((a, b) => a.date.localeCompare(b.date)).map((session, index) => ({ ...session, lessonNumber: index + 1 }))
}

export function recalculateFutureLessons(existing: AttendanceSession[], oldWeekdays: Weekday[], startDate: string, weekdays: Weekday[], lessonsPerWeekday: number, today: string, createId: () => string) {
  const preserved = existing.filter((session) => session.date < today || Object.keys(session.attendance).length > 0)
  const occurrenceStarts: Partial<Record<Weekday, number>> = {}
  weekdays.forEach((weekday, index) => {
    const oldWeekday = oldWeekdays[index]
    if (!oldWeekday) return
    occurrenceStarts[weekday] = preserved.filter((session) => session.weekday === oldWeekday || (!session.weekday && weekdayNumber[oldWeekday] === dateFromKey(session.date).getDay())).length
  })
  const latestPreserved = preserved.reduce((latest, session) => session.date > latest ? session.date : latest, today)
  const dayAfterLatest = dateKey(addDays(dateFromKey(latestPreserved), 1))
  const generated = generateCourseLessons(startDate, weekdays, lessonsPerWeekday, createId, occurrenceStarts, dayAfterLatest)
  return [...preserved, ...generated].sort((a, b) => a.date.localeCompare(b.date)).map((session, index) => ({ ...session, lessonNumber: index + 1 }))
}

export function rescheduleLesson(existing: AttendanceSession[], sessionId: string, newDate: string, weekdays: Weekday[]) {
  const target = existing.find((session) => session.id === sessionId)
  if (!target || !isValidDateKey(newDate) || newDate <= target.date || Object.keys(target.attendance).length) return undefined
  const ordered = [...existing].sort((a, b) => (a.lessonNumber ?? Number.MAX_SAFE_INTEGER) - (b.lessonNumber ?? Number.MAX_SAFE_INTEGER) || a.date.localeCompare(b.date))
  const targetIndex = ordered.findIndex((session) => session.id === sessionId)
  const affected = ordered.slice(targetIndex)
  if (affected.some((session) => Object.keys(session.attendance).length)) return undefined

  const occupiedDates = new Set(ordered.slice(0, targetIndex).map((session) => session.date))
  if (occupiedDates.has(newDate)) return undefined
  const scheduleWeekdays = weekdays.length ? weekdays : [target.weekday ?? (Object.keys(weekdayNumber).find((day) => weekdayNumber[day as Weekday] === dateFromKey(target.date).getDay()) as Weekday)]
  const nextScheduledDate = (after: string) => {
    let candidate = addDays(dateFromKey(after), 1)
    let holidayAdjusted = false
    while (!scheduleWeekdays.some((weekday) => weekdayNumber[weekday] === candidate.getDay()) || nationalHolidayName(candidate) || occupiedDates.has(dateKey(candidate))) {
      if (scheduleWeekdays.some((weekday) => weekdayNumber[weekday] === candidate.getDay()) && nationalHolidayName(candidate)) holidayAdjusted = true
      candidate = addDays(candidate, 1)
    }
    occupiedDates.add(dateKey(candidate))
    return { date: dateKey(candidate), holidayAdjusted }
  }

  let lastDate = newDate
  const shiftedSessions: { id: string; fromDate: string; date: string; lessonNumber?: number }[] = []
  const lessons = ordered.map((session) => {
    const affectedIndex = affected.findIndex((item) => item.id === session.id)
    if (affectedIndex < 0) return session
    const next = affectedIndex === 0 ? { date: newDate, holidayAdjusted: false } : nextScheduledDate(lastDate)
    lastDate = next.date
    if (session.date !== next.date) shiftedSessions.push({ id: session.id, fromDate: session.date, date: next.date, lessonNumber: session.lessonNumber })
    return { ...session, date: next.date, holidayAdjusted: next.holidayAdjusted }
  }).map((session, index) => ({ ...session, lessonNumber: index + 1 }))
  return { lessons: lessons.sort((a, b) => a.date.localeCompare(b.date)), weekdays, shiftedSessions }
}
