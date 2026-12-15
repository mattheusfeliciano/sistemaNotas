import { BookOpen, ChevronDown } from 'lucide-react'
import { useLocale } from '../../../contexts/LocaleContext'
import type { Module, ModuleMaterial } from '../../../types'
import ModuleMaterialsManager from './ModuleMaterialsManager'

type ClassMaterialsBoardProps = { modules: Module[]; onSave: (moduleId: string, materials: ModuleMaterial[]) => Promise<boolean> }

export default function ClassMaterialsBoard({ modules, onSave }: ClassMaterialsBoardProps) {
  const { t } = useLocale()
  if (!modules.length) return <div className="empty-state"><BookOpen size={24} /><p>{t('Crie um módulo antes de adicionar materiais.')}</p></div>

  return <section className="class-materials-board">{modules.map((module) => <details className="class-material-module" key={module.id}>
    <summary><span><BookOpen size={17} /><strong>{module.name}</strong></span><small>{module.materials?.length ?? 0} {t((module.materials?.length ?? 0) === 1 ? 'material' : 'materiais')}</small><ChevronDown size={16} /></summary>
    <ModuleMaterialsManager materials={module.materials ?? []} onSave={(materials) => onSave(module.id, materials)} />
  </details>)}</section>
}
