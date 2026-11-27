/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'http' (padrão) ou 'mock'. */
  readonly VITE_API_MODE?: string
  /** Origem da API quando não usa o proxy do Vite (ex.: https://api.exemplo.edu). */
  readonly VITE_API_URL?: string
  /** Endereço público do front usado no QR (ex.: http://192.168.0.10:5173). */
  readonly VITE_PUBLIC_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  /** VLibras Widget, carregado por src/lib/vlibras.ts. */
  VLibras?: { Widget: new (rootPath?: string) => unknown }
}
