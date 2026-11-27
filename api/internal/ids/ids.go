// Package ids gera identificadores, tokens e o formato de data usado na API.
package ids

import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"time"
)

// Novo gera um UUID v4.
func Novo() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:])
}

func sortear(alfabeto string, n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	for i := range b {
		b[i] = alfabeto[int(b[i])%len(alfabeto)]
	}
	return string(b)
}

// CodigoConvite gera 6 caracteres sem ambíguos (sem I, O, 0, 1); 32 símbolos, sem viés.
func CodigoConvite() string { return sortear("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6) }

// TokenSala gera o token de 22 caracteres [0-9a-z] do link da sala (36 símbolos; viés desprezível).
func TokenSala() string {
	const alfabeto = "0123456789abcdefghijklmnopqrstuvwxyz"
	out := make([]byte, 0, 22)
	for len(out) < 22 {
		b := make([]byte, 32)
		_, _ = rand.Read(b)
		for _, x := range b {
			if int(x) < 252 && len(out) < 22 { // 252 = 7*36: rejeição elimina o viés
				out = append(out, alfabeto[int(x)%36])
			}
		}
	}
	return string(out)
}

// Segredo gera n bytes aleatórios em base64url.
func Segredo(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

// ISO formata como Date.prototype.toISOString (UTC, milissegundos).
func ISO(t time.Time) string { return t.UTC().Format("2006-01-02T15:04:05.000Z") }
