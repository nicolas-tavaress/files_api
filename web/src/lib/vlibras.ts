// VLibras Widget (governo federal): botão que traduz para Libras, com avatar,
// o texto que a pessoa seleciona na página. Fica só na interface; a API não muda.
// https://vlibras.gov.br

// A raiz precisa ser o gov.br: o player (iframe unity/index.html) só sai como
// text/html de lá; no jsDelivr vem como text/plain e o avatar nunca carrega.
const RAIZ = 'https://vlibras.gov.br/app'
const SCRIPT = `${RAIZ}/vlibras-plugin.js`

let carregado = false

/** Carrega o widget uma vez. Sem rede, o portal segue normal, só sem o botão. */
export function carregarVLibras() {
  if (carregado || typeof document === 'undefined') return
  carregado = true
  const s = document.createElement('script')
  s.src = SCRIPT
  s.async = true
  s.onload = () => {
    try {
      if (window.VLibras) new window.VLibras.Widget(RAIZ)
      if (ehIOS()) remendarIconesIOS()
    } catch {
      /* widget indisponível: ignora */
    }
  }
  s.onerror = () => {
    carregado = false
  }
  document.body.appendChild(s)
}

// Contorno para um bug do VLibras v7 no Safari do iOS (acontece também em
// vlibras.gov.br): os ícones são <i> com `mask-image: var(--icon)` dentro do
// shadow DOM, e o iOS não desenha essas máscaras. Os botões existem e funcionam,
// mas ficam invisíveis (inclusive o de fechar). Aqui trocamos a máscara por um
// símbolo de texto. Remover quando o VLibras corrigir.
const TEXTO = '\uFE0E' // pede glifo de texto, não emoji colorido
const SIMBOLOS: [string, string][] = [
  ['x', '✕'],
  ['expand', '⤢'],
  ['collapse', '⤡'],
  ['shrink', '⤡'],
  ['menu', '☰'],
  ['play', '▶'],
  ['pause', '❚❚'],
  ['repeat', '↻'],
  ['skip', '⏭'],
  ['subtitle', 'CC'],
  ['subtitle-off', 'CC'],
  ['settings', '⚙'],
  ['emotions/', '☺'],
  ['hands', '✋'],
  ['help', '?'],
  ['info', 'i'],
]

const CSS_IOS =
  'i[style*="--icon"]{-webkit-mask:none!important;mask:none!important;background:none!important;' +
  'display:inline-flex!important;align-items:center;justify-content:center;font:600 1.05em/1 system-ui,sans-serif;color:inherit}' +
  SIMBOLOS.map(([nome, s]) => `${seletor(nome)}{content:"${s}${TEXTO}"}`).join('') +
  `${seletor('subtitle-off')}{text-decoration:line-through}`

/**
 * Seletor do ::before do ícone NOME. O WebKit devolve o atributo style escapado
 * (`url(https\:\/\/…\/icons\/x\.webp)`) e o Chrome não (`…/icons/x.webp`), então
 * casa os dois formatos.
 */
function seletor(nome: string) {
  const fim = nome.endsWith('/') ? nome : `${nome}.webp`
  const escapado = `icons/${fim}`.replace(/[/.]/g, (c) => `\\\\${c}`)
  return `i[style*="/icons/${fim}"]::before,i[style*="${escapado}"]::before`
}

function ehIOS() {
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** O app do widget só entra no DOM quando a pessoa toca no botão; espera por ele. */
function remendarIconesIOS() {
  const aplicar = () => {
    const sombra = document.getElementById('vlibras-app-root')?.shadowRoot
    if (!sombra || sombra.getElementById('aulahub-icones')) return
    const estilo = document.createElement('style')
    estilo.id = 'aulahub-icones'
    estilo.textContent = CSS_IOS
    sombra.append(estilo)
  }
  aplicar()
  new MutationObserver(aplicar).observe(document.body, { childList: true })
}

/** Esconde ou mostra o botão do VLibras (ex.: na tela projetada com o QR). */
export function ocultarVLibras(ocultar: boolean) {
  if (ocultar) document.body.dataset.vlibras = 'oculto'
  else delete document.body.dataset.vlibras
}
