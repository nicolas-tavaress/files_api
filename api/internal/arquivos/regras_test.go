package arquivos

import "testing"

func TestErroNomeTamanho(t *testing.T) {
	casos := map[string]struct {
		nome    string
		tamanho int64
		msg     string
	}{
		"ok":           {"aula.pdf", 10, ""},
		"bloqueada":    {"x.EXE", 10, "Arquivos .exe não são aceitos."},
		"desconhecida": {"x.gif", 10, "Tipo .gif não permitido."},
		"sem ext":      {"Makefile", 10, `"Makefile" não tem extensão.`},
		"vazio":        {"a.txt", 0, `"a.txt" está vazio.`},
		"grande":       {"f.png", 20*mb + 1, `"f.png" passa do limite de 20 MB para imagens.`},
	}
	for nome, c := range casos {
		if got := ErroNomeTamanho(c.nome, c.tamanho); got != c.msg {
			t.Errorf("%s: %q, esperado %q", nome, got, c.msg)
		}
	}
}

func TestConteudoConfere(t *testing.T) {
	casos := []struct {
		nome string
		cab  string
		ok   bool
	}{
		{"a.pdf", "%PDF-1.7", true},
		{"a.pdf", "MZ\x90\x00", false},
		{"a.txt", "MZ\x90\x00", false},
		{"a.png", "\x89PNG\r\n\x1a\nxxxx", true},
		{"a.jpg", "\xff\xd8\xff\xe0", true},
		{"a.docx", "PK\x03\x04", true},
		{"a.xlsx", "%PDF-", false},
		{"a.zip", "\x7fELF", false},
		{"a.csv", "a,b\x00c", false},
		{"a.py", "#!/usr/bin/env python\nprint(1)", true},
	}
	for _, c := range casos {
		if got := ConteudoConfere(c.nome, []byte(c.cab)); got != c.ok {
			t.Errorf("%s %q: %v", c.nome, c.cab, got)
		}
	}
}
