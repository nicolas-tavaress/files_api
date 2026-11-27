import { useId } from 'react'
import { ApiError, mensagemDeErro } from '../../api/errors'
import { TIPOS_MATERIAL, type Aula, type Material, type MaterialInput, type TipoMaterial } from '../../api/types'
import { ROTULO_TIPO } from '../../lib/formatos'
import { Campo, Input, Select, Textarea } from '../ui'
import { rotuloAula } from './cache'

export interface ValoresMaterial {
  titulo: string
  tipo: TipoMaterial
  aulaId: string
  descricao: string
  linkExterno: string
}

export function valoresIniciais(m?: Material, aulaId = ''): ValoresMaterial {
  return {
    titulo: m?.titulo ?? '',
    tipo: m?.tipo ?? 'SLIDE',
    aulaId: m ? (m.aulaId ?? '') : aulaId,
    descricao: m?.descricao ?? '',
    linkExterno: m?.linkExterno ?? '',
  }
}

/** O campo de link aparece para o tipo LINK ou quando já existe um link salvo. */
export const mostraLink = (v: ValoresMaterial) => v.tipo === 'LINK' || v.linkExterno !== ''

export function paraInput(v: ValoresMaterial): MaterialInput {
  return {
    titulo: v.titulo.trim(),
    tipo: v.tipo,
    aulaId: v.aulaId || undefined,
    descricao: v.descricao.trim() || undefined,
    linkExterno: mostraLink(v) ? v.linkExterno.trim() || undefined : undefined,
  }
}

export interface ErrosForm {
  campos: Record<string, string>
  geral: string | null
}

export const SEM_ERROS: ErrosForm = { campos: {}, geral: null }

/** Separa erros 422 por campo; o resto vira mensagem geral. */
export function errosDe(err: unknown): ErrosForm {
  if (err instanceof ApiError && err.errors?.length) {
    const campos: Record<string, string> = {}
    for (const e of err.errors) campos[e.field] = e.message
    return { campos, geral: null }
  }
  return { campos: {}, geral: mensagemDeErro(err) }
}

/** Validação local rápida, espelhando as regras do servidor. */
export function validarLocal(v: ValoresMaterial): ErrosForm {
  const campos: Record<string, string> = {}
  const t = v.titulo.trim()
  if (t.length < 3 || t.length > 200) campos.titulo = 'O título deve ter de 3 a 200 caracteres.'
  if (v.tipo === 'LINK' && !v.linkExterno.trim()) campos.linkExterno = 'Informe o link.'
  else if (mostraLink(v) && v.linkExterno.trim() && !/^https:\/\/\S+$/i.test(v.linkExterno.trim()))
    campos.linkExterno = 'O link precisa começar com https://'
  return { campos, geral: null }
}

export function CamposMaterial({
  valores,
  aoMudar,
  aulas,
  erros,
  desabilitado,
}: {
  valores: ValoresMaterial
  aoMudar: (v: ValoresMaterial) => void
  aulas: Aula[]
  erros: Record<string, string>
  desabilitado?: boolean
}) {
  const id = useId()
  const set = <K extends keyof ValoresMaterial>(k: K, val: ValoresMaterial[K]) => aoMudar({ ...valores, [k]: val })

  return (
    <div className="space-y-4">
      <Campo rotulo="Título" htmlFor={`${id}-titulo`} erro={erros.titulo}>
        <Input
          id={`${id}-titulo`}
          value={valores.titulo}
          onChange={(e) => set('titulo', e.target.value)}
          placeholder="Ex.: Slides — Introdução a grafos"
          maxLength={200}
          disabled={desabilitado}
          aria-invalid={!!erros.titulo}
          required
        />
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Tipo" htmlFor={`${id}-tipo`} erro={erros.tipo}>
          <Select
            id={`${id}-tipo`}
            value={valores.tipo}
            onChange={(e) => set('tipo', e.target.value as TipoMaterial)}
            disabled={desabilitado}
          >
            {TIPOS_MATERIAL.map((t) => (
              <option key={t} value={t}>
                {ROTULO_TIPO[t]}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo rotulo="Aula (opcional)" htmlFor={`${id}-aula`} erro={erros.aulaId}>
          <Select
            id={`${id}-aula`}
            value={valores.aulaId}
            onChange={(e) => set('aulaId', e.target.value)}
            disabled={desabilitado}
          >
            <option value="">Sem aula vinculada</option>
            {aulas.map((a) => (
              <option key={a.id} value={a.id}>
                {rotuloAula(a)} · {a.titulo}
              </option>
            ))}
          </Select>
        </Campo>
      </div>

      {mostraLink(valores) && (
        <Campo
          rotulo={valores.tipo === 'LINK' ? 'Link' : 'Link externo (opcional)'}
          htmlFor={`${id}-link`}
          erro={erros.linkExterno}
          dica="Apenas endereços https://"
        >
          <Input
            id={`${id}-link`}
            type="url"
            inputMode="url"
            value={valores.linkExterno}
            onChange={(e) => set('linkExterno', e.target.value)}
            placeholder="https://"
            disabled={desabilitado}
            aria-invalid={!!erros.linkExterno}
          />
        </Campo>
      )}

      <Campo rotulo="Descrição (opcional)" htmlFor={`${id}-desc`} erro={erros.descricao}>
        <Textarea
          id={`${id}-desc`}
          value={valores.descricao}
          onChange={(e) => set('descricao', e.target.value)}
          maxLength={5000}
          rows={3}
          placeholder="O que é, o que estudar, prazos…"
          disabled={desabilitado}
        />
      </Campo>
    </div>
  )
}
