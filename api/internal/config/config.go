// Package config lê a configuração do servidor a partir de variáveis de ambiente.
package config

import (
	"crypto/rand"
	"os"
	"strconv"
	"strings"
)

// Config reúne tudo o que o servidor precisa para subir.
type Config struct {
	Addr        string
	DataDir     string
	CORSOrigins []string
	JWTSecret   []byte
	// SegredoGerado indica que AULAHUB_JWT_SECRET estava ausente e um segredo
	// aleatório foi gerado (tokens não sobrevivem a reinícios).
	SegredoGerado bool
	// MaxUploadBytes limita o corpo de cada requisição multipart.
	MaxUploadBytes int64
}

// Load lê as variáveis AULAHUB_* aplicando os padrões.
func Load() Config {
	c := Config{
		Addr:           env("AULAHUB_ADDR", ":8080"),
		DataDir:        env("AULAHUB_DATA_DIR", "./data"),
		MaxUploadBytes: 1 << 30,
	}
	if v := strings.TrimSpace(os.Getenv("AULAHUB_MAX_UPLOAD_BYTES")); v != "" {
		if n, err := strconv.ParseInt(v, 10, 64); err == nil && n > 0 {
			c.MaxUploadBytes = n
		}
	}
	for _, o := range strings.Split(os.Getenv("AULAHUB_CORS_ORIGINS"), ",") {
		if o = strings.TrimSpace(o); o != "" {
			c.CORSOrigins = append(c.CORSOrigins, o)
		}
	}
	if s := os.Getenv("AULAHUB_JWT_SECRET"); s != "" {
		c.JWTSecret = []byte(s)
	} else {
		c.JWTSecret = make([]byte, 32)
		_, _ = rand.Read(c.JWTSecret)
		c.SegredoGerado = true
	}
	return c
}

func env(chave, padrao string) string {
	if v := strings.TrimSpace(os.Getenv(chave)); v != "" {
		return v
	}
	return padrao
}
