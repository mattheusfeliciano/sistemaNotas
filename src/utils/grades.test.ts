import { describe, expect, it } from 'vitest'
import { courseAverage, moduleAverage, performance, validScore } from './grades'

describe('moduleAverage', () => {
  it('requires the mandatory exam and ignores empty work fields', () => {
    expect(moduleAverage('prova-trabalhos', { trabalhos: [9, undefined, 7] })).toBeNull()
    expect(moduleAverage('prova-trabalhos', { prova: 8, trabalhos: [9, undefined, 7] })).toBe(10)
  })

  it('calculates the project as the final module grade', () => {
    expect(moduleAverage('projeto', { projeto: 8.75, trabalhos: [] })).toBe(8.75)
    expect(moduleAverage('projeto', { trabalhos: [] })).toBeNull()
  })

  it('requires both theory and practice scores', () => {
    expect(moduleAverage('teorica-pratica', { teorica: 6, trabalhos: [] })).toBeNull()
    expect(moduleAverage('teorica-pratica', { teorica: 6, pratica: 8, trabalhos: [] })).toBe(7)
  })
})

describe('courseAverage and performance', () => {
  it('averages only concluded modules with a valid grade', () => {
    const student = { scores: { done: { projeto: 8, trabalhos: [] }, missing: { trabalhos: [] }, pending: { projeto: 2, trabalhos: [] } } }
    const modules = [{ id: 'done', model: 'projeto' as const, status: 'concluido' }, { id: 'missing', model: 'projeto' as const, status: 'concluido' }, { id: 'pending', model: 'projeto' as const, status: 'andamento' }]
    expect(courseAverage(student, modules)).toBe(8)
    expect(performance(8, 7)).toBe('Aprovado')
    expect(performance(5, 7)).toBe('Recuperação')
    expect(performance(4.99, 7)).toBe('Reprovado')
    expect(performance(null, 7)).toBe('Pendente')
  })
})

describe('validScore', () => {
  it('accepts decimal values and rejects values outside the range or malformed input', () => {
    expect(validScore('7,5')).toBe(7.5)
    expect(validScore('10')).toBe(10)
    expect(validScore('10.1')).toBeUndefined()
    expect(validScore('-1')).toBeUndefined()
    expect(validScore('abc')).toBeUndefined()
    expect(validScore('')).toBeUndefined()
  })
})
