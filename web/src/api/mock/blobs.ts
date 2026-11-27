// Armazena o conteúdo dos anexos no IndexedDB (localStorage não comporta arquivos).

const DB_NOME = 'aulahub-arquivos'
const STORE = 'anexos'

let dbPromise: Promise<IDBDatabase> | null = null

function abrir(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NOME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

async function tx<T>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, modo)
    const req = fn(t.objectStore(STORE))
    t.oncomplete = () => resolve(req.result)
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  })
}

export const blobs = {
  salvar: (id: string, blob: Blob) => tx('readwrite', (s) => s.put(blob, id)).then(() => undefined),
  ler: (id: string) => tx<Blob | undefined>('readonly', (s) => s.get(id)),
  remover: (id: string) => tx('readwrite', (s) => s.delete(id)).then(() => undefined),
  async removerVarios(ids: string[]) {
    await Promise.all(ids.map((id) => blobs.remover(id)))
  },
}
