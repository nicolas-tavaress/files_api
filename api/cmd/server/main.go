// Comando server sobe a API do AulaHub.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"aulahub/api/internal/arquivos"
	"aulahub/api/internal/auth"
	"aulahub/api/internal/config"
	"aulahub/api/internal/httpapi"
	"aulahub/api/internal/servico"
	"aulahub/api/internal/store"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(log)
	if err := rodar(log); err != nil {
		log.Error("servidor parou com erro", "erro", err)
		os.Exit(1)
	}
}

func rodar(log *slog.Logger) error {
	cfg := config.Load()
	if err := os.MkdirAll(cfg.DataDir, 0o750); err != nil {
		return err
	}
	if err := cfg.CarregarSegredo(); err != nil {
		return err
	}
	if cfg.SegredoGerado {
		log.Info("segredo JWT criado em jwt.secret dentro do diretório de dados")
	}
	st, err := store.Abrir(filepath.Join(cfg.DataDir, "aulahub.db"))
	if err != nil {
		return err
	}
	defer st.Fechar()
	disco, err := arquivos.NovoDisco(cfg.DataDir)
	if err != nil {
		return err
	}
	svc := servico.Novo(st, disco, auth.NovoEmissor(cfg.JWTSecret), log)
	svc.LimiteBlob = cfg.BlobMaxBytes

	ctx, parar := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer parar()

	if os.Getenv("AULAHUB_SEED") == "false" {
		log.Info("AULAHUB_SEED=false: espaço principal sem dados nem contas de exemplo")
	} else if semeou, err := svc.SemearPrincipal(ctx); err != nil {
		return err
	} else if semeou {
		log.Info("espaço principal populado com dados de exemplo")
	}

	go func() {
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for {
			if err := svc.LimparSalasVencidas(ctx); err != nil && ctx.Err() == nil {
				log.Warn("limpeza de salas falhou", "erro", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
		}
	}()

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           httpapi.Novo(svc, disco, cfg, log),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
	erros := make(chan error, 1)
	go func() {
		log.Info("API ouvindo", "addr", cfg.Addr, "dataDir", cfg.DataDir, "webDir", cfg.WebDir, "trustProxy", cfg.TrustProxy, "blobMaxBytes", cfg.BlobMaxBytes)
		erros <- srv.ListenAndServe()
	}()
	select {
	case err := <-erros:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		log.Info("encerrando")
		c, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(c)
	}
	return nil
}
