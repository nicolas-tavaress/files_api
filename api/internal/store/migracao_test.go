package store

import (
	"bytes"
	"context"
	"database/sql"
	"path/filepath"
	"testing"
)

// criarBancoAntigo cria um banco só com 001 e 002 (turma com disciplina, aulas
// e materiais direto na turma) e alguns dados, como estava antes de 003.
func criarBancoAntigo(t *testing.T, caminho string) {
	t.Helper()
	db, err := sql.Open("sqlite", "file:"+caminho+"?_pragma=foreign_keys(1)")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := db.Exec(q, args...); err != nil {
			t.Fatalf("%v: %s", err, q)
		}
	}
	exec(`CREATE TABLE schema_migrations (versao TEXT PRIMARY KEY)`)
	for _, nome := range []string{"migrations/001_inicial.sql", "migrations/002_blobs.sql"} {
		b, err := migracoes.ReadFile(nome)
		if err != nil {
			t.Fatal(err)
		}
		exec(string(b))
		exec(`INSERT INTO schema_migrations (versao) VALUES (?)`, nome)
	}
	const quando = "2026-08-01T12:00:00.000Z"
	for _, esp := range []string{"", "sala1"} {
		exec(`INSERT INTO usuarios (id, espaco, nome, email, papel, criado_em) VALUES (?,?,?,?,?,?)`,
			"prof"+esp, esp, "Prof", "prof@x.com", "PROFESSOR", quando)
	}
	exec(`INSERT INTO turmas (id, espaco, nome, disciplina, periodo, codigo_convite, criada_em) VALUES
		('t1', '', 'ADS-3A Noturno', 'Banco de Dados II', '2026.2', 'AAAAAA', ?),
		('t2', 'sala1', 'SI-4A Noturno', 'Computação em Nuvem', '2026.2', 'BBBBBB', ?)`, quando, quando)
	exec(`INSERT INTO turma_membros (espaco, turma_id, usuario_id, papel) VALUES ('', 't1', 'prof', 'PROFESSOR'), ('sala1', 't2', 'profsala1', 'PROFESSOR')`)
	exec(`INSERT INTO aulas (id, espaco, turma_id, data_aula, numero, titulo, descricao) VALUES
		('a1', '', 't1', '2026-08-01', 1, 'Modelo relacional', 'Chaves'),
		('a2', '', 't1', '2026-08-08', 2, 'Normalização', NULL),
		('a3', 'sala1', 't2', '2026-08-02', 1, 'IaaS', NULL)`)
	mat := `INSERT INTO materiais (id, espaco, turma_id, aula_id, tipo, titulo, status, publicado_em, autor_id, criado_em, atualizado_em)
		VALUES (?,?,?,?,?,?,?,?,?,?,?)`
	exec(mat, "m1", "", "t1", "a1", "SLIDE", "Slides 1", "PUBLICADO", quando, "prof", quando, quando)
	exec(mat, "m2", "", "t1", nil, "RESUMO_PROVA", "Resumo P1", "RASCUNHO", nil, "prof", quando, quando)
	exec(mat, "m3", "", "t1", "a2", "ATIVIDADE", "Lista", "ARQUIVADO", quando, "prof", quando, quando)
	exec(mat, "m4", "sala1", "t2", "a3", "SLIDE", "Nuvem", "PUBLICADO", quando, "profsala1", quando, quando)
	anexo := `INSERT INTO anexos (id, espaco, material_id, nome_original, mime_type, tamanho_bytes, enviado_em, armazenamento) VALUES (?,?,?,?,?,?,?,?)`
	exec(anexo, "x1", "", "m1", "slides.pdf", "application/pdf", 3, quando, "BANCO")
	exec(`INSERT INTO anexo_blobs (anexo_id, espaco, dados) VALUES ('x1', '', ?)`, []byte("PDF"))
	exec(anexo, "x2", "", "m2", "resumo.pdf", "application/pdf", 10, quando, "DISCO")
	exec(anexo, "x3", "sala1", "m4", "nuvem.pdf", "application/pdf", 4, quando, "BANCO")
	exec(`INSERT INTO anexo_blobs (anexo_id, espaco, dados) VALUES ('x3', 'sala1', ?)`, []byte("NUVE"))
}

func TestMigracaoDoEsquemaAntigo(t *testing.T) {
	caminho := filepath.Join(t.TempDir(), "antigo.db")
	criarBancoAntigo(t, caminho)

	st, err := Abrir(caminho)
	if err != nil {
		t.Fatal(err)
	}
	defer st.Fechar()
	db := st.db

	// esquema: 003 aplicada, turmas sem disciplina, FKs ligadas e íntegras
	var n int
	db.QueryRow(`SELECT COUNT(*) FROM schema_migrations WHERE versao = 'migrations/003_materias.sql'`).Scan(&n)
	if n != 1 {
		t.Fatal("003 não registrada")
	}
	db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('turmas') WHERE name = 'disciplina'`).Scan(&n)
	if n != 0 {
		t.Fatal("turmas ainda tem disciplina")
	}
	var fk int
	db.QueryRow(`PRAGMA foreign_keys`).Scan(&fk)
	if fk != 1 {
		t.Fatal("foreign_keys deveria voltar ligado depois da migração")
	}
	rows, err := db.Query(`PRAGMA foreign_key_check`)
	if err != nil {
		t.Fatal(err)
	}
	if rows.Next() {
		t.Fatal("foreign_key_check com violações")
	}
	rows.Close()
	for tabela, pai := range map[string]string{"anexos": "materiais", "anexo_blobs": "anexos"} {
		db.QueryRow(`SELECT COUNT(*) FROM pragma_foreign_key_list(?) WHERE "table" = ?`, tabela, pai).Scan(&n)
		if n != 1 {
			t.Fatalf("FK de %s para %s perdida", tabela, pai)
		}
	}

	ctx := context.Background()
	err = st.Tx(ctx, func(tx *Tx) error {
		esperado := map[string]struct {
			esp, nome          string
			aulas, mats, anexo []string
		}{
			"t1": {"", "Banco de Dados II", []string{"a1", "a2"}, []string{"m1", "m2", "m3"}, []string{"x1", "x2"}},
			"t2": {"sala1", "Computação em Nuvem", []string{"a3"}, []string{"m4"}, []string{"x3"}},
		}
		for turmaID, e := range esperado {
			turma, err := tx.TurmaPorID(e.esp, turmaID)
			if err != nil {
				t.Fatalf("turma %s: %v", turmaID, err)
			}
			ms, err := tx.MateriasDaTurma(e.esp, turmaID)
			if err != nil {
				return err
			}
			if len(ms) != 1 || ms[0].Nome != e.nome || ms[0].Espaco != e.esp || ms[0].CriadaEm != turma.CriadaEm || len(ms[0].ID) != 36 {
				t.Fatalf("matéria de %s: %+v", turmaID, ms)
			}
			mt := ms[0]
			aulas, err := tx.AulasDaMateria(e.esp, mt.ID)
			if err != nil {
				return err
			}
			if len(aulas) != len(e.aulas) {
				t.Fatalf("aulas de %s: %+v", turmaID, aulas)
			}
			for i, a := range aulas {
				if a.ID != e.aulas[i] || a.MateriaID != mt.ID || a.TurmaID != turmaID || a.Numero != int64(i+1) {
					t.Fatalf("aula: %+v", a)
				}
			}
			mats, err := tx.MateriaisDaMateria(e.esp, mt.ID)
			if err != nil {
				return err
			}
			if len(mats) != len(e.mats) {
				t.Fatalf("materiais de %s: %d", turmaID, len(mats))
			}
			for i, m := range mats {
				if m.ID != e.mats[i] || m.MateriaID != mt.ID || m.TurmaID != turmaID {
					t.Fatalf("material (ordem preservada?): %+v", m)
				}
			}
			anexos, err := tx.AnexosDaMateria(e.esp, mt.ID)
			if err != nil {
				return err
			}
			total := 0
			for _, l := range anexos {
				total += len(l)
			}
			if total != len(e.anexo) {
				t.Fatalf("anexos de %s: %d", turmaID, total)
			}
		}
		// detalhes preservados
		m1, _ := tx.MaterialPorID("", "m1")
		m2, _ := tx.MaterialPorID("", "m2")
		if m1.AulaID != "a1" || m1.Status != "PUBLICADO" || m1.PublicadoEm == "" || m2.AulaID != "" || m2.Status != "RASCUNHO" {
			t.Fatalf("materiais alterados: %+v %+v", m1, m2)
		}
		a1, _ := tx.AulaPorID("", "a1")
		if a1.Descricao != "Chaves" || a1.Titulo != "Modelo relacional" {
			t.Fatalf("aula alterada: %+v", a1)
		}
		x2, _ := tx.AnexoPorID("", "x2")
		if x2.Armazenamento != ArmazenamentoDisco || x2.MaterialID != "m2" {
			t.Fatalf("anexo em disco: %+v", x2)
		}
		if dados, err := tx.LerBlob("", "x1"); err != nil || !bytes.Equal(dados, []byte("PDF")) {
			t.Fatalf("BLOB perdido: %q %v", dados, err)
		}
		if dados, err := tx.LerBlob("sala1", "x3"); err != nil || !bytes.Equal(dados, []byte("NUVE")) {
			t.Fatalf("BLOB da sala perdido: %q %v", dados, err)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

	// as restrições novas valem: número único por matéria, FK para matéria
	mt := func(esp, turmaID string) *Materia {
		var out *Materia
		st.Tx(ctx, func(tx *Tx) error {
			ms, _ := tx.MateriasDaTurma(esp, turmaID)
			out = ms[0]
			return nil
		})
		return out
	}
	m1 := mt("", "t1")
	err = st.Tx(ctx, func(tx *Tx) error {
		return tx.InserirAula(&Aula{ID: "dup", Espaco: "", TurmaID: "t1", MateriaID: m1.ID, DataAula: "2026-08-15", Numero: 1, Titulo: "Dup"})
	})
	if err == nil {
		t.Fatal("número repetido na mesma matéria deveria falhar")
	}
	err = st.Tx(ctx, func(tx *Tx) error {
		return tx.InserirAula(&Aula{ID: "orfa", Espaco: "", TurmaID: "t1", MateriaID: "nao-existe", DataAula: "2026-08-15", Numero: 9, Titulo: "Órfã"})
	})
	if err == nil {
		t.Fatal("aula com matéria inexistente deveria falhar (FK)")
	}
	err = st.Tx(ctx, func(tx *Tx) error {
		outra := &Materia{ID: "m-nova", Espaco: "", TurmaID: "t1", Nome: "Outra", CriadaEm: "2026-08-15T00:00:00.000Z"}
		if err := tx.InserirMateria(outra); err != nil {
			return err
		}
		return tx.InserirAula(&Aula{ID: "a-nova", Espaco: "", TurmaID: "t1", MateriaID: outra.ID, DataAula: "2026-08-15", Numero: 1, Titulo: "Mesma numeração"})
	})
	if err != nil {
		t.Fatalf("aula 1 em outra matéria deveria ser aceita: %v", err)
	}

	// cascatas: excluir a matéria leva materiais, anexos e BLOBs; aula apagada solta o material
	err = st.Tx(ctx, func(tx *Tx) error {
		if err := tx.ExcluirAula("", "a2"); err != nil {
			return err
		}
		m3, _ := tx.MaterialPorID("", "m3")
		if m3.AulaID != "" {
			t.Fatal("ON DELETE SET NULL de aula_id não funciona")
		}
		return tx.ExcluirMateria("", m1.ID)
	})
	if err != nil {
		t.Fatal(err)
	}
	db.QueryRow(`SELECT COUNT(*) FROM anexo_blobs WHERE espaco = ''`).Scan(&n)
	if n != 0 {
		t.Fatalf("BLOBs da matéria excluída: %d", n)
	}
	db.QueryRow(`SELECT COUNT(*) FROM anexos WHERE espaco = ''`).Scan(&n)
	if n != 0 {
		t.Fatalf("anexos da matéria excluída: %d", n)
	}

	// limpeza de sala inclui matérias
	if err := st.Tx(ctx, func(tx *Tx) error { return tx.ApagarEspaco("sala1") }); err != nil {
		t.Fatal(err)
	}
	db.QueryRow(`SELECT COUNT(*) FROM materias WHERE espaco = 'sala1'`).Scan(&n)
	if n != 0 {
		t.Fatal("ApagarEspaco não apagou as matérias")
	}

	// reabrir não reaplica nada
	st.Fechar()
	st2, err := Abrir(caminho)
	if err != nil {
		t.Fatal(err)
	}
	st2.Fechar()
}
