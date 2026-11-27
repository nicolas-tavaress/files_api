import { useState } from 'react'
import { api } from '../../api/client'
import { mensagemDeErro } from '../../api/errors'
import type { Anexo } from '../../api/types'
import { salvarBlob } from '../../lib/arquivos'
import { useToast } from '../Toast'

/** Baixa um anexo e salva no navegador; expõe qual anexo está em andamento. */
export function useBaixarAnexo() {
  const avisar = useToast()
  const [baixandoId, setBaixandoId] = useState<string | null>(null)

  async function baixar(anexo: Pick<Anexo, 'id'>) {
    setBaixandoId(anexo.id)
    try {
      const { blob, nomeOriginal } = await api.materiais.baixarAnexo(anexo.id)
      salvarBlob(blob, nomeOriginal)
    } catch (err) {
      avisar(mensagemDeErro(err), 'erro')
    } finally {
      setBaixandoId(null)
    }
  }

  return { baixar, baixandoId }
}
