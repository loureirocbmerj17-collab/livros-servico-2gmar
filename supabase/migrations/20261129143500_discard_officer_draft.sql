CREATE OR REPLACE FUNCTION livros.audit_book() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.status <> 'Rascunho' OR OLD.signature IS NOT NULL OR OLD.review IS NOT NULL
     OR EXISTS (SELECT 1 FROM livros.revisions
                WHERE date=OLD.date AND (status <> 'Rascunho' OR signature IS NOT NULL OR review IS NOT NULL)) THEN
   RAISE EXCEPTION 'Exclusão de livro bloqueada';
  END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
  NEW.version := greatest(NEW.version, 1 + coalesce((SELECT max(version) FROM livros.revisions WHERE date=NEW.date), 0));
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='Conferido' THEN RAISE EXCEPTION 'Livro conferido: edição bloqueada'; END IF;
 IF TG_OP='UPDATE' AND (NEW.version<>OLD.version+1 OR NEW.author<>OLD.author OR NEW.date<>OLD.date) THEN RAISE EXCEPTION 'Versão ou autoria inválida'; END IF;
 INSERT INTO livros.revisions(date,version,actor,updated,status,data,signature,review,pdf)
 VALUES(NEW.date,NEW.version,NEW.actor,NEW.updated,NEW.status,NEW.data,NEW.signature,NEW.review,NEW.pdf);
 RETURN NEW;
END;$$;
