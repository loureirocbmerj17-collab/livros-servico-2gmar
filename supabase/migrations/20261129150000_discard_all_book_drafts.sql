CREATE OR REPLACE FUNCTION livros.audit_nautical_book() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.status <> 'Rascunho' OR OLD.signature IS NOT NULL OR OLD.review IS NOT NULL
     OR EXISTS (SELECT 1 FROM livros.nautical_revisions
                WHERE date=OLD.date AND (status <> 'Rascunho' OR signature IS NOT NULL OR review IS NOT NULL)) THEN
   RAISE EXCEPTION 'Exclusão de livro bloqueada';
  END IF;
  DELETE FROM livros.nautical_purchases WHERE date=OLD.date;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
  NEW.version := greatest(NEW.version, 1 + coalesce((SELECT max(version) FROM livros.nautical_revisions WHERE date=NEW.date), 0));
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='Conferido' THEN RAISE EXCEPTION 'Livro conferido: edição bloqueada'; END IF;
 IF TG_OP='UPDATE' AND (NEW.version<>OLD.version+1 OR NEW.author<>OLD.author OR NEW.date<>OLD.date) THEN RAISE EXCEPTION 'Versão ou autoria inválida'; END IF;
 INSERT INTO livros.nautical_revisions(date,version,actor,updated,status,data,signature,review,pdf)
 VALUES(NEW.date,NEW.version,NEW.actor,NEW.updated,NEW.status,NEW.data,NEW.signature,NEW.review,NEW.pdf);
 RETURN NEW;
END;$$;

CREATE OR REPLACE FUNCTION livros.audit_ssmt_book() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.status <> 'Rascunho' OR OLD.signature IS NOT NULL OR OLD.review IS NOT NULL
     OR EXISTS (SELECT 1 FROM livros.ssmt_revisions
                WHERE date=OLD.date AND (status <> 'Rascunho' OR signature IS NOT NULL OR review IS NOT NULL)) THEN
   RAISE EXCEPTION 'Exclusão de livro bloqueada';
  END IF;
  DELETE FROM livros.ssmt_purchases WHERE date=OLD.date;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
  NEW.version := greatest(NEW.version, 1 + coalesce((SELECT max(version) FROM livros.ssmt_revisions WHERE date=NEW.date), 0));
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='Conferido' THEN RAISE EXCEPTION 'Livro conferido: edição bloqueada'; END IF;
 IF TG_OP='UPDATE' AND (NEW.version<>OLD.version+1 OR NEW.author<>OLD.author OR NEW.date<>OLD.date) THEN RAISE EXCEPTION 'Versão ou autoria inválida'; END IF;
 INSERT INTO livros.ssmt_revisions(date,version,actor,updated,status,data,signature,review,pdf)
 VALUES(NEW.date,NEW.version,NEW.actor,NEW.updated,NEW.status,NEW.data,NEW.signature,NEW.review,NEW.pdf);
 RETURN NEW;
END;$$;

CREATE OR REPLACE FUNCTION livros.audit_supervisor_book() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.status <> 'Rascunho' OR OLD.signature IS NOT NULL OR OLD.review IS NOT NULL
     OR EXISTS (SELECT 1 FROM livros.supervisor_revisions
                WHERE date=OLD.date AND (status <> 'Rascunho' OR signature IS NOT NULL OR review IS NOT NULL)) THEN
   RAISE EXCEPTION 'Exclusão de livro bloqueada';
  END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
  NEW.version := greatest(NEW.version, 1 + coalesce((SELECT max(version) FROM livros.supervisor_revisions WHERE date=NEW.date), 0));
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='Conferido' THEN RAISE EXCEPTION 'Livro conferido: edição bloqueada'; END IF;
 IF TG_OP='UPDATE' AND (NEW.version<>OLD.version+1 OR NEW.author<>OLD.author OR NEW.date<>OLD.date) THEN RAISE EXCEPTION 'Versão ou autoria inválida'; END IF;
 INSERT INTO livros.supervisor_revisions(date,version,actor,updated,status,data,signature,review,pdf)
 VALUES(NEW.date,NEW.version,NEW.actor,NEW.updated,NEW.status,NEW.data,NEW.signature,NEW.review,NEW.pdf);
 RETURN NEW;
END;$$;

CREATE OR REPLACE FUNCTION livros.audit_adjunto_book() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.status <> 'Rascunho' OR OLD.signature IS NOT NULL OR OLD.review IS NOT NULL
     OR EXISTS (SELECT 1 FROM livros.adjunto_revisions
                WHERE date=OLD.date AND (status <> 'Rascunho' OR signature IS NOT NULL OR review IS NOT NULL)) THEN
   RAISE EXCEPTION 'Exclusão de livro bloqueada';
  END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
  NEW.version := greatest(NEW.version, 1 + coalesce((SELECT max(version) FROM livros.adjunto_revisions WHERE date=NEW.date), 0));
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='Conferido' THEN RAISE EXCEPTION 'Livro conferido: edição bloqueada'; END IF;
 IF TG_OP='UPDATE' AND (NEW.version<>OLD.version+1 OR NEW.author<>OLD.author OR NEW.date<>OLD.date) THEN RAISE EXCEPTION 'Versão ou autoria inválida'; END IF;
 INSERT INTO livros.adjunto_revisions(date,version,actor,updated,status,data,signature,review,pdf)
 VALUES(NEW.date,NEW.version,NEW.actor,NEW.updated,NEW.status,NEW.data,NEW.signature,NEW.review,NEW.pdf);
 RETURN NEW;
END;$$;
