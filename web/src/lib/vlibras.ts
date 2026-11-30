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
    } catch {
      /* widget indisponível: ignora */
    }
  }
  s.onerror = () => {
    carregado = false
  }
  document.body.appendChild(s)
}

/** Esconde ou mostra o botão do VLibras (ex.: na tela projetada com o QR). */
export function ocultarVLibras(ocultar: boolean) {
  if (ocultar) document.body.dataset.vlibras = 'oculto'
  else delete document.body.dataset.vlibras
}
