CREATE TABLE "lote_ia" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "lote_ia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"lote_id" text NOT NULL,
	"empresa_id" integer NOT NULL,
	"edital_id" integer NOT NULL,
	"finalidade" "finalidade_ia" NOT NULL,
	"modelo" text NOT NULL,
	"hash_entrada" text NOT NULL,
	"lido_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lote_ia_lote_id_unique" UNIQUE("lote_id")
);
--> statement-breakpoint
ALTER TABLE "lote_ia" ADD CONSTRAINT "lote_ia_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lote_ia" ADD CONSTRAINT "lote_ia_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lote_ia_pendente_idx" ON "lote_ia" USING btree ("lido_em");