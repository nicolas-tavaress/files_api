-- Turma → Matérias → (Aulas + Materiais).
-- A turma deixa de ter disciplina; cada turma existente ganha uma matéria com
-- o nome da antiga disciplina, e as aulas e os materiais dela passam a
-- pertencer a essa matéria. aulas e materiais mantêm turma_id (o acesso
-- continua decidido pelo vínculo com a turma).
--
-- O migrador roda esta migração com foreign_keys desligado (é o procedimento
-- recomendado pelo SQLite para reconstruir tabelas: com ele ligado, DROP TABLE
-- dispararia as ações ON DELETE) e confere PRAGMA foreign_key_check antes do
-- COMMIT.

CREATE TABLE materias (
    id        TEXT PRIMARY KEY,
    espaco    TEXT NOT NULL,
    turma_id  TEXT NOT NULL REFERENCES turmas (id) ON DELETE CASCADE,
    nome      TEXT NOT NULL,
    descricao TEXT,
    criada_em TEXT NOT NULL
);
CREATE INDEX idx_materias_turma ON materias (espaco, turma_id);

-- Uma matéria por turma, com id no formato UUID v4.
INSERT INTO materias (id, espaco, turma_id, nome, descricao, criada_em)
SELECT lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' ||
       substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + abs(random()) % 4, 1) ||
       substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
       espaco, id, disciplina, NULL, criada_em
FROM turmas ORDER BY rowid;

-- aulas: ganha materia_id; o número passa a ser único por matéria.
CREATE TABLE aulas_nova (
    id         TEXT PRIMARY KEY,
    espaco     TEXT NOT NULL,
    turma_id   TEXT NOT NULL REFERENCES turmas (id) ON DELETE CASCADE,
    materia_id TEXT NOT NULL REFERENCES materias (id) ON DELETE CASCADE,
    data_aula  TEXT NOT NULL,
    numero     INTEGER NOT NULL,
    titulo     TEXT NOT NULL,
    descricao  TEXT,
    UNIQUE (materia_id, numero)
);
INSERT INTO aulas_nova (id, espaco, turma_id, materia_id, data_aula, numero, titulo, descricao)
SELECT a.id, a.espaco, a.turma_id, m.id, a.data_aula, a.numero, a.titulo, a.descricao
FROM aulas a JOIN materias m ON m.turma_id = a.turma_id
ORDER BY a.rowid;

-- materiais: ganha materia_id. A ordem (rowid) é preservada porque as listas
-- usam a ordem de criação. A FK de aula_id aponta para "aulas", que será a
-- tabela nova depois do RENAME.
CREATE TABLE materiais_nova (
    id            TEXT PRIMARY KEY,
    espaco        TEXT NOT NULL,
    turma_id      TEXT NOT NULL REFERENCES turmas (id) ON DELETE CASCADE,
    materia_id    TEXT NOT NULL REFERENCES materias (id) ON DELETE CASCADE,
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
INSERT INTO materiais_nova (id, espaco, turma_id, materia_id, aula_id, tipo, titulo, descricao, link_externo,
                            status, publicado_em, autor_id, criado_em, atualizado_em)
SELECT x.id, x.espaco, x.turma_id, m.id, x.aula_id, x.tipo, x.titulo, x.descricao, x.link_externo,
       x.status, x.publicado_em, x.autor_id, x.criado_em, x.atualizado_em
FROM materiais x JOIN materias m ON m.turma_id = x.turma_id
ORDER BY x.rowid;

-- anexos continua apontando para "materiais" (a tabela nova, após o RENAME).
DROP TABLE materiais;
DROP TABLE aulas;
ALTER TABLE aulas_nova RENAME TO aulas;
ALTER TABLE materiais_nova RENAME TO materiais;

CREATE INDEX idx_aulas_materia ON aulas (espaco, materia_id);
CREATE INDEX idx_materiais_turma ON materiais (espaco, turma_id);
CREATE INDEX idx_materiais_materia ON materiais (espaco, materia_id);

ALTER TABLE turmas DROP COLUMN disciplina;
