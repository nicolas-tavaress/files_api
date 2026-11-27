// Package arquivos valida os arquivos enviados (mesmas regras de web/src/lib/arquivos.ts,
// mais checagem do conteúdo real) e guarda os bytes em disco.
package arquivos

import (
	"bytes"
	"fmt"
	"strings"
)

const mb = 1024 * 1024

// MaxArquivosPorEnvio é o máximo de arquivos aceitos numa única requisição.
const MaxArquivosPorEnvio = 10

type categoria struct {
	nome       string
	extensoes  []string
	limiteByte int64
}

var categorias = []categoria{
	{"Documentos", []string{"pdf", "docx", "doc", "odt", "txt", "md"}, 100 * mb},
	{"Apresentações", []string{"pptx", "ppt", "odp"}, 100 * mb},
	{"Planilhas", []string{"xlsx", "xls", "ods", "csv"}, 100 * mb},
	{"Imagens", []string{"png", "jpg", "jpeg", "webp", "svg"}, 20 * mb},
	{"Compactados", []string{"zip", "rar", "7z"}, 500 * mb},
	{"Vídeo e áudio", []string{"mp4", "webm", "mp3"}, 500 * mb},
	{"Código-fonte", []string{"py", "java", "js", "sql", "ipynb", "c", "cpp"}, 20 * mb},
}

var bloqueadas = []string{"exe", "bat", "cmd", "msi", "sh", "ps1", "dll", "jar"}

// Extensao devolve a extensão em minúsculas (sem ponto), ou "".
func Extensao(nome string) string {
	i := strings.LastIndex(nome, ".")
	if i < 0 {
		return ""
	}
	return strings.ToLower(nome[i+1:])
}

func categoriaDe(ext string) *categoria {
	for i := range categorias {
		for _, e := range categorias[i].extensoes {
			if e == ext {
				return &categorias[i]
			}
		}
	}
	return nil
}

func contem(lista []string, v string) bool {
	for _, x := range lista {
		if x == v {
			return true
		}
	}
	return false
}

// ErroNomeTamanho valida extensão e tamanho; devolve "" se o arquivo é aceito.
func ErroNomeTamanho(nome string, tamanho int64) string {
	ext := Extensao(nome)
	if ext == "" {
		return aspas(nome) + " não tem extensão."
	}
	if contem(bloqueadas, ext) {
		return fmt.Sprintf("Arquivos .%s não são aceitos.", ext)
	}
	cat := categoriaDe(ext)
	if cat == nil {
		return fmt.Sprintf("Tipo .%s não permitido.", ext)
	}
	if tamanho > cat.limiteByte {
		return msgLimite(nome, cat)
	}
	if tamanho == 0 {
		return aspas(nome) + " está vazio."
	}
	return ""
}

func msgLimite(nome string, cat *categoria) string {
	return fmt.Sprintf("%s passa do limite de %s para %s.", aspas(nome), FormatarBytes(cat.limiteByte), strings.ToLower(cat.nome))
}

// LimiteDe devolve o limite em bytes da extensão (0 se não permitida).
func LimiteDe(nome string) int64 {
	if c := categoriaDe(Extensao(nome)); c != nil && !contem(bloqueadas, Extensao(nome)) {
		return c.limiteByte
	}
	return 0
}

// FormatarBytes replica formatarBytes do front.
func FormatarBytes(b int64) string {
	if b < 1024 {
		return fmt.Sprintf("%d B", b)
	}
	f := func(v float64) string {
		if v < 10 {
			return fmt.Sprintf("%.1f", v)
		}
		return fmt.Sprintf("%.0f", v)
	}
	kb := float64(b) / 1024
	if kb < 1024 {
		return f(kb) + " KB"
	}
	m := kb / 1024
	if m < 1024 {
		return f(m) + " MB"
	}
	return fmt.Sprintf("%.1f GB", m/1024)
}

var mimes = map[string]string{
	"pdf": "application/pdf", "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"doc": "application/msword", "odt": "application/vnd.oasis.opendocument.text", "txt": "text/plain",
	"md": "text/markdown", "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	"ppt": "application/vnd.ms-powerpoint", "odp": "application/vnd.oasis.opendocument.presentation",
	"xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xls": "application/vnd.ms-excel",
	"ods": "application/vnd.oasis.opendocument.spreadsheet", "csv": "text/csv", "png": "image/png",
	"jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp", "svg": "image/svg+xml",
	"zip": "application/zip", "rar": "application/vnd.rar", "7z": "application/x-7z-compressed",
	"mp4": "video/mp4", "webm": "video/webm", "mp3": "audio/mpeg", "py": "text/x-python",
	"java": "text/x-java", "js": "text/javascript", "sql": "application/sql", "ipynb": "application/x-ipynb+json",
	"c": "text/x-c", "cpp": "text/x-c++",
}

// MimeDe devolve o MIME canônico da extensão do nome.
func MimeDe(nome string) string {
	if m, ok := mimes[Extensao(nome)]; ok {
		return m
	}
	return "application/octet-stream"
}

// TamanhoCabecalho é quantos bytes iniciais bastam para ConteudoConfere.
const TamanhoCabecalho = 512

var (
	zipAssin = [][]byte{[]byte("PK\x03\x04"), []byte("PK\x05\x06")}
	oleAssin = [][]byte{{0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1}}
)

func comecaCom(c []byte, assin ...[]byte) bool {
	for _, a := range assin {
		if bytes.HasPrefix(c, a) {
			return true
		}
	}
	return false
}

// ConteudoConfere checa o magic number do início do arquivo contra a extensão.
// Executáveis (PE/ELF/Mach-O) são recusados com qualquer extensão; arquivos de
// texto não podem conter bytes NUL no cabeçalho.
func ConteudoConfere(nome string, cab []byte) bool {
	if comecaCom(cab, []byte("MZ"), []byte("\x7fELF"), []byte{0xCF, 0xFA, 0xED, 0xFE}, []byte{0xCE, 0xFA, 0xED, 0xFE}, []byte{0xCA, 0xFE, 0xBA, 0xBE}) {
		return false
	}
	switch Extensao(nome) {
	case "pdf":
		return bytes.HasPrefix(cab, []byte("%PDF-"))
	case "png":
		return bytes.HasPrefix(cab, []byte("\x89PNG\r\n\x1a\n"))
	case "jpg", "jpeg":
		return bytes.HasPrefix(cab, []byte{0xFF, 0xD8, 0xFF})
	case "webp":
		return len(cab) >= 12 && string(cab[:4]) == "RIFF" && string(cab[8:12]) == "WEBP"
	case "zip", "docx", "xlsx", "pptx", "odt", "ods", "odp":
		return comecaCom(cab, zipAssin...)
	case "doc", "xls", "ppt":
		return comecaCom(cab, oleAssin...)
	case "rar":
		return bytes.HasPrefix(cab, []byte("Rar!\x1a\x07"))
	case "7z":
		return bytes.HasPrefix(cab, []byte{'7', 'z', 0xBC, 0xAF, 0x27, 0x1C})
	case "mp4":
		return len(cab) >= 8 && string(cab[4:8]) == "ftyp"
	case "webm":
		return bytes.HasPrefix(cab, []byte{0x1A, 0x45, 0xDF, 0xA3})
	case "mp3":
		return bytes.HasPrefix(cab, []byte("ID3")) || (len(cab) >= 2 && cab[0] == 0xFF && cab[1]&0xE0 == 0xE0)
	case "txt", "md", "csv", "svg", "py", "java", "js", "sql", "ipynb", "c", "cpp":
		return !bytes.Contains(cab, []byte{0})
	}
	return true
}

// MsgConteudo é a mensagem quando o conteúdo não bate com a extensão.
func MsgConteudo(nome string) string {
	return fmt.Sprintf("O conteúdo de %s não corresponde a um arquivo .%s.", aspas(nome), Extensao(nome))
}

func aspas(s string) string { return "\"" + s + "\"" }
