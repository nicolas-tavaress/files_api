// Package store é a camada de persistência em SQLite (modernc.org/sqlite, sem CGO).
// Todas as consultas de domínio recebem o espaço e filtram por ele.
package store

import (
	"context"
	"database/sql"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"

	_ "modernc.org/sqlite"
)

//go:embed migrations/*.sql
var migracoes embed.FS

// ErrNaoEncontrado indica que a linha não existe (no espaço consultado).
var ErrNaoEncontrado = errors.New("não encontrado")

// Store guarda a conexão com o banco.
type Store struct {
	db *sql.DB
}

// Abrir abre (ou cria) o banco em caminho e aplica as migrações pendentes.
func Abrir(caminho string) (*Store, error) {
	dsn := "file:" + caminho + "?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_txlock=immediate"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// Uma conexão só: SQLite serializa escritas de todo jeito e isso evita SQLITE_BUSY.
	db.SetMaxOpenConns(1)
	s := &Store{db: db}
	if err := s.migrar(); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

// Fechar fecha o banco.
func (s *Store) Fechar() error { return s.db.Close() }

// migrar aplica as migrações pendentes, cada uma numa transação.
//
// As migrações rodam numa conexão dedicada com foreign_keys desligado: é o
// procedimento do SQLite para reconstruir tabelas (criar nova, copiar, DROP,
// RENAME), já que com ele ligado o DROP TABLE dispara as ações ON DELETE e o
// PRAGMA não muda dentro de uma transação. Antes do COMMIT, PRAGMA
// foreign_key_check precisa voltar vazio; senão a migração é desfeita.
func (s *Store) migrar() error {
	ctx := context.Background()
	conn, err := s.db.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()
	if _, err := conn.ExecContext(ctx, `PRAGMA foreign_keys = OFF`); err != nil {
		return err
	}
	// Religa antes de devolver a conexão ao pool (o defer roda antes do Close).
	defer conn.ExecContext(ctx, `PRAGMA foreign_keys = ON`)

	if _, err := conn.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (versao TEXT PRIMARY KEY)`); err != nil {
		return err
	}
	nomes, err := fs.Glob(migracoes, "migrations/*.sql")
	if err != nil {
		return err
	}
	sort.Strings(nomes)
	for _, nome := range nomes {
		var n int
		if err := conn.QueryRowContext(ctx, `SELECT COUNT(*) FROM schema_migrations WHERE versao = ?`, nome).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			continue
		}
		sqlTexto, err := migracoes.ReadFile(nome)
		if err != nil {
			return err
		}
		if err := aplicarMigracao(ctx, conn, nome, string(sqlTexto)); err != nil {
			return err
		}
	}
	return nil
}

func aplicarMigracao(ctx context.Context, conn *sql.Conn, nome, sqlTexto string) error {
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, sqlTexto); err != nil {
		return fmt.Errorf("migração %s: %w", nome, err)
	}
	rows, err := tx.QueryContext(ctx, `PRAGMA foreign_key_check`)
	if err != nil {
		return err
	}
	violada := rows.Next()
	var tabela string
	if violada {
		var rowid, pai, fk any
		rows.Scan(&tabela, &rowid, &pai, &fk)
	}
	rows.Close()
	if violada {
		return fmt.Errorf("migração %s: chave estrangeira inválida em %s", nome, tabela)
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO schema_migrations (versao) VALUES (?)`, nome); err != nil {
		return err
	}
	return tx.Commit()
}

// Tx é uma transação; todos os métodos de consulta ficam nela.
type Tx struct {
	tx  *sql.Tx
	ctx context.Context
}

// Tx executa fn numa transação; erro em fn desfaz tudo.
func (s *Store) Tx(ctx context.Context, fn func(*Tx) error) error {
	t, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if err := fn(&Tx{tx: t, ctx: ctx}); err != nil {
		t.Rollback()
		return err
	}
	return t.Commit()
}

func (t *Tx) exec(q string, args ...any) (sql.Result, error) {
	return t.tx.ExecContext(t.ctx, q, args...)
}
func (t *Tx) query(q string, args ...any) (*sql.Rows, error) {
	return t.tx.QueryContext(t.ctx, q, args...)
}
func (t *Tx) row(q string, args ...any) *sql.Row { return t.tx.QueryRowContext(t.ctx, q, args...) }

func nulo(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func naoEncontrado(err error) error {
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNaoEncontrado
	}
	return err
}

func afetou(r sql.Result, err error) error {
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrNaoEncontrado
	}
	return nil
}

func listaStrings(rows *sql.Rows, err error) ([]string, error) {
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var s string
		if err := rows.Scan(&s); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func placeholders(n int) string { return strings.TrimSuffix(strings.Repeat("?,", n), ",") }
