-- Toda tabela de domínio tem a coluna espaco: '' = espaço principal,
-- senão o token da sala de apresentação. Toda consulta filtra por ela.

CREATE TABLE usuarios (
    id         TEXT PRIMARY KEY,
    espaco     TEXT NOT NULL,
    nome       TEXT NOT NULL,
    email      TEXT NOT NULL,
    papel      TEXT NOT NULL CHECK (papel IN ('PROFESSOR', 'ALUNO')),
    senha_hash TEXT NOT NULL DEFAULT '',
    criado_em  TEXT NOT NULL,
    UNIQUE (espaco, email)
);

CREATE TABLE turmas (
    id             TEXT PRIMARY KEY,
    espaco         TEXT NOT NULL,
    nome           TEXT NOT NULL,
    disciplina     TEXT NOT NULL,
    periodo        TEXT NOT NULL,
    codigo_convite TEXT NOT NULL,
    criada_em      TEXT NOT NULL,
    UNIQUE (espaco, codigo_convite)
);

-- seq preserva a ordem de inclusão (como os arrays do mock).
CREATE TABLE turma_membros (
    seq        INTEGER PRIMARY KEY AUTOINCREMENT,
    espaco     TEXT NOT NULL,
    turma_id   TEXT NOT NULL REFERENCES turmas (id) ON DELETE CASCADE,
    usuario_id TEXT NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    papel      TEXT NOT NULL CHECK (papel IN ('PROFESSOR', 'ALUNO')),
    UNIQUE (turma_id, usuario_id)
);
CREATE INDEX idx_membros_usuario ON turma_membros (espaco, usuario_id);

CREATE TABLE aulas (
    id        TEXT PRIMARY KEY,
    espaco    TEXT NOT NULL,
    turma_id  TEXT NOT NULL REFERENCES turmas (id) ON DELETE CASCADE,
    data_aula TEXT NOT NULL,
    numero    INTEGER NOT NULL,
    titulo    TEXT NOT NULL,
    descricao TEXT,
    UNIQUE (turma_id, numero)
);

CREATE TABLE materiais (
    id            TEXT PRIMARY KEY,
    espaco        TEXT NOT NULL,
    turma_id      TEXT NOT NULL REFERENCES turmas (id) ON DELETE CASCADE,
    aula_id       TEXT REFERENCES aulas (id) ON DELETE SET NULL,
    tipo          TEXT NOT NULL,
    titulo        TEXT NOT NULL,
    descricao     TEXT,
    link_externo  TEXT,
    status        TEXT NOT NULL CHECK (status IN ('RASCUNHO', 'PUBLICADO', 'ARQUIVADO')),
    publicado_em  TEXT,
    autor_id      TEXT NOT NULL,
    criado_em     TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
);
CREATE INDEX idx_materiais_turma ON materiais (espaco, turma_id);

CREATE TABLE anexos (
    seq           INTEGER PRIMARY KEY AUTOINCREMENT,
    id            TEXT NOT NULL UNIQUE,
    espaco        TEXT NOT NULL,
    material_id   TEXT NOT NULL REFERENCES materiais (id) ON DELETE CASCADE,
    nome_original TEXT NOT NULL,
    mime_type     TEXT NOT NULL,
    tamanho_bytes INTEGER NOT NULL,
    enviado_em    TEXT NOT NULL
);
CREATE INDEX idx_anexos_material ON anexos (espaco, material_id);

CREATE TABLE salas (
    token       TEXT PRIMARY KEY,
    criada_em   TEXT NOT NULL,
    expira_em   TEXT NOT NULL,
    encerrada   INTEGER NOT NULL DEFAULT 0,
    entradas    INTEGER NOT NULL DEFAULT 0,
    chave_hash  TEXT NOT NULL
);
