// VLibras Widget (governo federal): botão que traduz para Libras, com avatar,
// o texto que a pessoa seleciona na página. Fica só na interface; a API não muda.
// https://vlibras.gov.br

// Direto do jsDelivr, com versão fixa: vlibras.gov.br/app só redireciona (302)
// para cá, e no Safari (iOS) os ícones do widget, que são máscaras CSS buscadas
// com CORS, somem quando passam por esse redirect entre domínios (some até o X).
// Para atualizar o VLibras, troque a versão.
const RAIZ = 'https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/vlibras-portal@v7.12.3/app'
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
