package arquivos

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
)

// Disco guarda os arquivos em <raiz>/arquivos/<espaco>/<anexoId>.
// O nome original nunca vai para o disco; fica só no banco.
type Disco struct {
	raiz string
	tmp  string
}

var reSeguro = regexp.MustCompile(`^[a-zA-Z0-9-]+$`)

// NovoDisco prepara os diretórios dentro de dataDir.
func NovoDisco(dataDir string) (*Disco, error) {
	d := &Disco{raiz: filepath.Join(dataDir, "arquivos"), tmp: filepath.Join(dataDir, "tmp")}
	for _, p := range []string{d.raiz, d.tmp} {
		if err := os.MkdirAll(p, 0o750); err != nil {
			return nil, err
		}
	}
	return d, nil
}

func (d *Disco) dirEspaco(espaco string) (string, error) {
	if espaco == "" {
		return filepath.Join(d.raiz, "_principal"), nil
	}
	if !reSeguro.MatchString(espaco) {
		return "", fmt.Errorf("espaço inválido")
	}
	return filepath.Join(d.raiz, espaco), nil
}

// Caminho do arquivo de um anexo.
func (d *Disco) Caminho(espaco, id string) (string, error) {
	dir, err := d.dirEspaco(espaco)
	if err != nil || !reSeguro.MatchString(id) {
		return "", errors.New("caminho inválido")
	}
	return filepath.Join(dir, id), nil
}

// Gravar escreve bytes direto no destino (usado pelo seed).
func (d *Disco) Gravar(espaco, id string, dados []byte) error {
	p, err := d.Caminho(espaco, id)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(p), 0o750); err != nil {
		return err
	}
	return os.WriteFile(p, dados, 0o640)
}

// Mover leva um arquivo temporário recebido para o destino definitivo.
func (d *Disco) Mover(espaco, id, temp string) error {
	p, err := d.Caminho(espaco, id)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(p), 0o750); err != nil {
		return err
	}
	return os.Rename(temp, p)
}

// Abrir abre o arquivo de um anexo para leitura.
func (d *Disco) Abrir(espaco, id string) (*os.File, error) {
	p, err := d.Caminho(espaco, id)
	if err != nil {
		return nil, err
	}
	return os.Open(p)
}

// Remover apaga o arquivo de um anexo (ausente não é erro).
func (d *Disco) Remover(espaco, id string) {
	if p, err := d.Caminho(espaco, id); err == nil {
		_ = os.Remove(p)
	}
}

// RemoverEspaco apaga todos os arquivos de um espaço (sala).
func (d *Disco) RemoverEspaco(espaco string) error {
	dir, err := d.dirEspaco(espaco)
	if err != nil {
		return err
	}
	return os.RemoveAll(dir)
}

// Recebido é um arquivo de upload já gravado num temporário e validado.
type Recebido struct {
	Nome    string
	Tamanho int64
	Mime    string
	Temp    string
	// Erro é a mensagem de validação em PT-BR ("" = aceito).
	Erro string
}

// Descartar remove o temporário, se houver.
func (r *Recebido) Descartar() {
	if r.Temp != "" {
		_ = os.Remove(r.Temp)
		r.Temp = ""
	}
}

// Receber grava o conteúdo de r num temporário, validando extensão, limite da
// categoria, arquivo vazio e o conteúdo real. Erros de validação vão em
// Recebido.Erro; o erro de retorno é só de E/S.
func (d *Disco) Receber(r io.Reader, nome string) (*Recebido, error) {
	rec := &Recebido{Nome: nome, Mime: MimeDe(nome)}
	if msg := ErroNomeTamanho(nome, 1); msg != "" {
		n, err := io.Copy(io.Discard, r)
		rec.Tamanho, rec.Erro = n, msg
		return rec, err
	}
	limite := LimiteDe(nome)
	f, err := os.CreateTemp(d.tmp, "up-*")
	if err != nil {
		return nil, err
	}
	rec.Temp = f.Name()
	cab := make([]byte, TamanhoCabecalho)
	nc, errCab := io.ReadFull(r, cab)
	cab = cab[:nc]
	if errCab != nil && errCab != io.EOF && errCab != io.ErrUnexpectedEOF {
		f.Close()
		rec.Descartar()
		return nil, errCab
	}
	if _, err := f.Write(cab); err != nil {
		f.Close()
		rec.Descartar()
		return nil, err
	}
	n, err := io.Copy(f, io.LimitReader(r, limite+1-int64(nc)))
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		rec.Descartar()
		return nil, err
	}
	rec.Tamanho = int64(nc) + n
	if rec.Tamanho > limite {
		_, _ = io.Copy(io.Discard, r)
		rec.Erro = msgLimite(nome, categoriaDe(Extensao(nome)))
	} else if msg := ErroNomeTamanho(nome, rec.Tamanho); msg != "" {
		rec.Erro = msg
	} else if !ConteudoConfere(nome, cab) {
		rec.Erro = MsgConteudo(nome)
	}
	if rec.Erro != "" {
		rec.Descartar()
	}
	return rec, nil
}
