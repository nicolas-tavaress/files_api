// Package auth cuida de senhas (bcrypt) e tokens de sessão (JWT HS256).
package auth

import (
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

// Validade padrão de um token de sessão.
const Validade = 12 * time.Hour

// hashFicticio é usado para gastar o mesmo tempo quando o usuário não existe.
var hashFicticio, _ = bcrypt.GenerateFromPassword([]byte("aulahub-ficticio"), bcrypt.DefaultCost)

// HashSenha gera o hash bcrypt da senha.
func HashSenha(senha string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(senha), bcrypt.DefaultCost)
	return string(h), err
}

// ConferirSenha compara senha com o hash. Hash vazio (contas sem senha) nunca confere.
func ConferirSenha(hash, senha string) bool {
	if hash == "" {
		_ = bcrypt.CompareHashAndPassword(hashFicticio, []byte(senha))
		return false
	}
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(senha)) == nil
}

// Claims do token de sessão.
type Claims struct {
	// Espaco é "" para o espaço principal ou o token da sala de apresentação.
	Espaco string `json:"esp"`
	jwt.RegisteredClaims
}

// Emissor assina e valida tokens.
type Emissor struct {
	segredo []byte
}

// NovoEmissor cria um emissor com o segredo HMAC.
func NovoEmissor(segredo []byte) *Emissor { return &Emissor{segredo: segredo} }

// Emitir cria um token para o usuário no espaço, expirando em `expira`.
func (e *Emissor) Emitir(usuarioID, espaco string, agora, expira time.Time) (string, error) {
	c := Claims{
		Espaco: espaco,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   usuarioID,
			IssuedAt:  jwt.NewNumericDate(agora),
			ExpiresAt: jwt.NewNumericDate(expira),
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, c).SignedString(e.segredo)
}

// ErrTokenInvalido indica token ausente, malformado, adulterado ou vencido.
var ErrTokenInvalido = errors.New("token inválido")

// Validar confere assinatura, algoritmo e validade.
func (e *Emissor) Validar(token string) (*Claims, error) {
	c := &Claims{}
	t, err := jwt.ParseWithClaims(token, c, func(*jwt.Token) (any, error) { return e.segredo, nil },
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithExpirationRequired())
	if err != nil || !t.Valid || c.Subject == "" {
		return nil, ErrTokenInvalido
	}
	return c, nil
}
