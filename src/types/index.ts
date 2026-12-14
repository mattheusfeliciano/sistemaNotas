export type Model = 'prova-trabalhos' | 'projeto' | 'teorica-pratica'
export type Scores = { prova?: number; trabalhos: (number | undefined)[]; projeto?: number; teorica?: number; pratica?: number }
export type Student = { id: string; name: string; callNumber?: string; scores: Record<string, Scores> }
export type Module = { id: string; name: string; order: number; status: 'andamento' | 'concluido'; model: Model }
export type ClassGroup = { id: string; name: string; course: string; students: Student[]; modules: Module[] }
export type AppData = { classes: ClassGroup[]; passingGrade: number; demo: boolean; schemaVersion: number }
