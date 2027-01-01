-- Assinatura manuscrita salva no perfil do militar, para reutilizar ao assinar os livros.
-- Cada livro continua guardando a própria cópia da assinatura no momento da assinatura;
-- alterar ou remover a assinatura salva não altera livros já assinados.
CREATE TABLE livros.saved_signatures (
 rg text PRIMARY KEY REFERENCES livros.users(rg) ON DELETE CASCADE,
 drawing text NOT NULL CHECK (length(drawing) BETWEEN 20 AND 95000),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE livros.saved_signatures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON livros.saved_signatures FROM PUBLIC, anon, authenticated;
