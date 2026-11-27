package config

import "testing"

func TestCarregarSegredoPersiste(t *testing.T) {
	dir := t.TempDir()
	a := Config{DataDir: dir}
	if err := a.CarregarSegredo(); err != nil || !a.SegredoGerado || len(a.JWTSecret) < 32 {
		t.Fatalf("primeira carga: err=%v gerado=%v", err, a.SegredoGerado)
	}
	b := Config{DataDir: dir}
	if err := b.CarregarSegredo(); err != nil || b.SegredoGerado || string(b.JWTSecret) != string(a.JWTSecret) {
		t.Fatalf("segunda carga deveria reaproveitar o segredo: err=%v gerado=%v", err, b.SegredoGerado)
	}
	c := Config{DataDir: dir, JWTSecret: []byte("do-ambiente")}
	if err := c.CarregarSegredo(); err != nil || string(c.JWTSecret) != "do-ambiente" {
		t.Fatal("variável de ambiente deve ter prioridade")
	}
}
