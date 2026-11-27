// Package config lê a configuração do servidor a partir de variáveis de ambiente.
package config

import (
	"crypto/rand"
	"encoding/hex"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// Config reúne tudo o que o servidor precisa para subir.
type Config struct {
	Addr        string
	DataDir     string
	CORSOrigins []string
	JWTSecret   []byte
	// SegredoGerado indica que um segredo novo foi criado em DataDir/jwt.secret.
	SegredoGerado bool
	// MaxUploadBytes limita o corpo de cada requisição multipart.
	MaxUploadBytes int64
	// WebDir é a pasta do front compilado (web/dist). Vazio = só API.
	WebDir string
	// BlobMaxBytes: anexos até este tamanho ficam no banco; maiores, no disco.
	BlobMaxBytes int64
	// TrustProxy faz o IP do cliente vir de CF-Connecting-IP / X-Forwarded-For.
	TrustProxy bool
}

// Load lê as variáveis AULAHUB_* aplicando os padrões.
func Load() Config {
	c := Config{
		Addr:           env("AULAHUB_ADDR", ":8080"),
		DataDir:        env("AULAHUB_DATA_DIR", "./data"),
		MaxUploadBytes: 1 << 30,
		WebDir:         strings.TrimSpace(os.Getenv("AULAHUB_WEB_DIR")),
		TrustProxy:     os.Getenv("AULAHUB_TRUST_PROXY") == "true",
	}
	c.BlobMaxBytes = 10 << 20
	if v := strings.TrimSpace(os.Getenv("AULAHUB_BLOB_MAX_BYTES")); v != "" {
		if n, err := strconv.ParseInt(v, 10, 64); err == nil && n >= 0 {
			c.BlobMaxBytes = n
		}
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
	}
	return c
}

// CarregarSegredo garante um segredo JWT quando AULAHUB_JWT_SECRET não veio:
// lê DataDir/jwt.secret ou cria um novo, para as sessões sobreviverem a reinícios.
func (c *Config) CarregarSegredo() error {
	if len(c.JWTSecret) > 0 {
		return nil
	}
	caminho := filepath.Join(c.DataDir, "jwt.secret")
	if b, err := os.ReadFile(caminho); err == nil && len(strings.TrimSpace(string(b))) >= 32 {
		c.JWTSecret = []byte(strings.TrimSpace(string(b)))
		return nil
	}
	bruto := make([]byte, 32)
	if _, err := rand.Read(bruto); err != nil {
		return err
	}
	segredo := hex.EncodeToString(bruto)
	if err := os.WriteFile(caminho, []byte(segredo+"\n"), 0o600); err != nil {
		return err
	}
	c.JWTSecret = []byte(segredo)
	c.SegredoGerado = true
	return nil
}

func env(chave, padrao string) string {
	if v := strings.TrimSpace(os.Getenv(chave)); v != "" {
		return v
	}
	return padrao
}
