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

func (s *Store) migrar() error {
	if _, err := s.db.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (versao TEXT PRIMARY KEY)`); err != nil {
		return err
	}
	nomes, err := fs.Glob(migracoes, "migrations/*.sql")
	if err != nil {
		return err
	}
	sort.Strings(nomes)
	for _, nome := range nomes {
		var n int
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM schema_migrations WHERE versao = ?`, nome).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			continue
		}
		sqlTexto, err := migracoes.ReadFile(nome)
		if err != nil {
			return err
		}
		tx, err := s.db.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(string(sqlTexto)); err != nil {
			tx.Rollback()
			return fmt.Errorf("migração %s: %w", nome, err)
		}
		if _, err := tx.Exec(`INSERT INTO schema_migrations (versao) VALUES (?)`, nome); err != nil {
			tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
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
