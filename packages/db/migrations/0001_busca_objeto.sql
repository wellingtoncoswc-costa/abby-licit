-- unaccent() não é IMMUTABLE; o envoltório permite usá-lo num índice.
CREATE FUNCTION imutavel_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent', $1) $$;--> statement-breakpoint
CREATE INDEX edital_objeto_trgm_idx ON edital USING gin (imutavel_unaccent(lower(objeto)) gin_trgm_ops);
