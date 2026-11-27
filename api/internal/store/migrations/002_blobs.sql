-- Armazenamento híbrido: arquivos pequenos ficam no próprio banco (BLOB),
-- os grandes continuam no disco. Anexos já existentes estão no disco.
ALTER TABLE anexos ADD COLUMN armazenamento TEXT NOT NULL DEFAULT 'DISCO'
    CHECK (armazenamento IN ('BANCO', 'DISCO'));

-- Tabela separada para que listar materiais/anexos não carregue os bytes.
CREATE TABLE anexo_blobs (
    anexo_id TEXT PRIMARY KEY REFERENCES anexos (id) ON DELETE CASCADE,
    espaco   TEXT NOT NULL,
    dados    BLOB NOT NULL
);
CREATE INDEX idx_anexo_blobs_espaco ON anexo_blobs (espaco);
