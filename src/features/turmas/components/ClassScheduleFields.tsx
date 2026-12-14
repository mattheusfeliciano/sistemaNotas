import { useState } from 'react'
import type { ClassGroup, Weekday } from '../../../types'

export const weekdayLabels: Record<Weekday, string> = { segunda: 'Segunda-feira', terca: 'Terça-feira', quarta: 'Quarta-feira', quinta: 'Quinta-feira', sexta: 'Sexta-feira', sabado: 'Sábado', domingo: 'Domingo' }
export const weekdays = Object.keys(weekdayLabels) as Weekday[]

export default function ClassScheduleFields({ current }: { current?: ClassGroup }) {
  const [weeklyLessons, setWeeklyLessons] = useState<1 | 2>(current?.weeklyLessons ?? 1)
  const [weekday1, setWeekday1] = useState<Weekday | ''>(current?.weekdays?.[0] ?? '')
  const [weekday2, setWeekday2] = useState<Weekday | ''>(current?.weekdays?.[1] ?? '')
  return <>
    <label className="field-label">Data de início do curso<input name="startDate" type="date" required defaultValue={current?.startDate ?? ''} /></label>
    <label className="field-label">Aulas por semana<select name="weeklyLessons" value={weeklyLessons} onChange={(event) => setWeeklyLessons(Number(event.target.value) as 1 | 2)}><option value="1">1 aula por semana</option><option value="2">2 aulas por semana</option></select></label>
    <div className="schedule-day-grid">
      <label className="field-label">{weeklyLessons === 2 ? 'Primeiro dia' : 'Dia da aula'}<select name="weekday1" required value={weekday1} onChange={(event) => { const day = event.target.value as Weekday | ''; setWeekday1(day); if (day === weekday2) setWeekday2('') }}><option value="" disabled>Selecione o dia</option>{weekdays.map((day) => <option key={day} value={day}>{weekdayLabels[day]}</option>)}</select></label>
      {weeklyLessons === 2 && <label className="field-label">Segundo dia<select name="weekday2" required value={weekday2} onChange={(event) => setWeekday2(event.target.value as Weekday | '')}><option value="" disabled>Selecione o dia</option>{weekdays.filter((day) => day !== weekday1).map((day) => <option key={day} value={day}>{weekdayLabels[day]}</option>)}</select></label>}
    </div>
    <div className="schedule-time-grid"><label className="field-label">Início da aula<input name="startTime" type="time" required defaultValue={current?.startTime ?? ''} /></label><label className="field-label">Término da aula<input name="endTime" type="time" required defaultValue={current?.endTime ?? ''} /></label></div>
  </>
}
