import { FolderOpen, MousePointerClick, Smartphone } from 'lucide-react'
import { Logo } from '../Logo'

const PONTOS = [
  { icone: MousePointerClick, texto: 'O professor publica slides, atividades e links em poucos cliques.' },
  { icone: FolderOpen, texto: 'O aluno encontra tudo da turma em um só lugar, organizado por aula.' },
  { icone: Smartphone, texto: 'Funciona no computador e no celular, sem instalar nada.' },
]

/** Painel navy das telas de entrada (login e cadastro). Some no mobile. */
export function PainelMarca() {
  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:flex xl:p-14">
      <Logo claro />
      <div className="max-w-md">
        <p className="mb-4 text-xs font-semibold tracking-[0.16em] text-brand-400 uppercase">Repositório da turma</p>
        <h2 className="text-4xl leading-tight font-bold xl:text-5xl">
          Publicou na aula, <span className="text-brand-400">está no AulaHub.</span>
        </h2>
        <ul className="mt-10 space-y-5">
          {PONTOS.map(({ icone: Icone, texto }) => (
            <li key={texto} className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <Icone className="size-4 text-brand-400" aria-hidden />
              </span>
              <span className="pt-1.5 text-sm leading-relaxed text-navy-100/85">{texto}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-navy-100/50">Aulas, materiais e turmas sem e-mail perdido nem pendrive.</p>
    </aside>
  )
}
