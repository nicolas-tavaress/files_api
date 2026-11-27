import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.tsx'
import { ApiError } from './api/errors'
import { AuthProvider } from './auth/AuthProvider'
import { ToastProvider } from './components/Toast'
import './index.css'
import { carregarVLibras } from './lib/vlibras'

/** Sessão expirada ou sala encerrada: o AuthProvider escuta e volta para o login. */
function aoErro(err: unknown) {
  if (err instanceof ApiError && err.status === 401) window.dispatchEvent(new Event('aulahub:sessao-expirada'))
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: aoErro }),
  mutationCache: new MutationCache({ onError: aoErro }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2,
    },
  },
})

carregarVLibras()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
