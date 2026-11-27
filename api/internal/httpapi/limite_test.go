package httpapi

import (
	"testing"
	"time"
)

func TestLimitadorJanelaDeslizante(t *testing.T) {
	agora := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)
	l := novoLimitador(2, time.Hour)
	l.agora = func() time.Time { return agora }
	if ok, _ := l.permitir("a"); !ok {
		t.Fatal("1ª")
	}
	agora = agora.Add(10 * time.Minute)
	if ok, _ := l.permitir("a"); !ok {
		t.Fatal("2ª")
	}
	ok, espera := l.permitir("a")
	if ok || espera != 50*time.Minute {
		t.Fatalf("3ª: ok=%v espera=%v", ok, espera)
	}
	if ok, _ := l.permitir("b"); !ok {
		t.Fatal("outro IP não deveria ser limitado")
	}
	agora = agora.Add(51 * time.Minute)
	if ok, _ := l.permitir("a"); !ok {
		t.Fatal("deveria liberar após a janela")
	}
}
