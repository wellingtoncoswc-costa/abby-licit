CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."situacao_alerta" AS ENUM('pendente', 'enviado', 'falhou');--> statement-breakpoint
CREATE TYPE "public"."tipo_alerta" AS ENUM('resumo', 'imediato', 'dispensa', 'prazo', 'sistema');--> statement-breakpoint
CREATE TYPE "public"."situacao_sugestao" AS ENUM('pendente', 'aceita', 'recusada');--> statement-breakpoint
CREATE TYPE "public"."valor_feedback" AS ENUM('serve', 'nao_serve', 'descartado');--> statement-breakpoint
CREATE TYPE "public"."esfera" AS ENUM('F', 'E', 'M', 'D');--> statement-breakpoint
CREATE TYPE "public"."fonte_edital" AS ENUM('pncp', 'diario');--> statement-breakpoint
CREATE TYPE "public"."material_servico" AS ENUM('M', 'S');--> statement-breakpoint
CREATE TYPE "public"."tipo_orgao" AS ENUM('prefeitura', 'camara', 'autarquia', 'estado', 'federal', 'outro');--> statement-breakpoint
CREATE TYPE "public"."origem_termo" AS ENUM('manual', 'feedback', 'seed');--> statement-breakpoint
CREATE TYPE "public"."papel" AS ENUM('dono', 'membro');--> statement-breakpoint
CREATE TYPE "public"."porte" AS ENUM('ME', 'EPP', 'MEI');--> statement-breakpoint
CREATE TYPE "public"."tipo_cnae" AS ENUM('servico_presencial', 'servico_remoto', 'equipamento');--> statement-breakpoint
CREATE TYPE "public"."tipo_termo" AS ENUM('incluir', 'excluir');--> statement-breakpoint
CREATE TYPE "public"."finalidade_ia" AS ENUM('classificacao', 'ficha', 'diario', 'documento', 'cotacao', 'proposta');--> statement-breakpoint
CREATE TYPE "public"."nivel_ficha" AS ENUM('resumida', 'completa');--> statement-breakpoint
CREATE TABLE "alerta" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "alerta_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"empresa_id" integer NOT NULL,
	"tipo" "tipo_alerta" NOT NULL,
	"editais" integer[] DEFAULT '{}' NOT NULL,
	"modelo_whatsapp" text,
	"payload" jsonb,
	"situacao" "situacao_alerta" DEFAULT 'pendente' NOT NULL,
	"erro" text,
	"enviado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feedback" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "feedback_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"edital_id" integer NOT NULL,
	"empresa_id" integer NOT NULL,
	"usuario_id" integer,
	"valor" "valor_feedback" NOT NULL,
	"observacao" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ranking" (
	"edital_id" integer NOT NULL,
	"empresa_id" integer NOT NULL,
	"nota" numeric(5, 2) NOT NULL,
	"criterios" jsonb NOT NULL,
	"eliminado" boolean DEFAULT false NOT NULL,
	"motivo_eliminacao" text,
	"calculado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ranking_edital_id_empresa_id_pk" PRIMARY KEY("edital_id","empresa_id")
);
--> statement-breakpoint
CREATE TABLE "sugestao_termo" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sugestao_termo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"empresa_cnae_id" integer NOT NULL,
	"termo" text NOT NULL,
	"tipo" "tipo_termo" NOT NULL,
	"evidencias" integer DEFAULT 0 NOT NULL,
	"situacao" "situacao_sugestao" DEFAULT 'pendente' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "triagem" (
	"edital_id" integer NOT NULL,
	"empresa_id" integer NOT NULL,
	"passou" boolean NOT NULL,
	"cnaes_por_termo" text[] DEFAULT '{}' NOT NULL,
	"motivo_descarte" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "triagem_edital_id_empresa_id_pk" PRIMARY KEY("edital_id","empresa_id")
);
--> statement-breakpoint
CREATE TABLE "execucao_coleta" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "execucao_coleta_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"fonte" text NOT NULL,
	"tipo_job" text NOT NULL,
	"parametros" jsonb,
	"paginas" integer DEFAULT 0 NOT NULL,
	"novos" integer DEFAULT 0 NOT NULL,
	"atualizados" integer DEFAULT 0 NOT NULL,
	"falhas" jsonb,
	"duracao_ms" integer,
	"sucesso" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "diario_edicao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "diario_edicao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"fonte_diario_id" integer NOT NULL,
	"data" date NOT NULL,
	"numero" text,
	"url" text NOT NULL,
	"chave_armazenamento" text,
	"texto_extraido" text,
	"processada_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "diario_edicao_fonte_diario_id_url_unique" UNIQUE("fonte_diario_id","url")
);
--> statement-breakpoint
CREATE TABLE "fonte_diario" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "fonte_diario_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"empresa_id" integer NOT NULL,
	"municipio_ibge" integer,
	"url" text NOT NULL,
	"formato" text,
	"ativo" boolean DEFAULT true NOT NULL,
	"ultima_edicao_em" timestamp with time zone,
	"ultima_leitura_em" timestamp with time zone,
	"falhas_seguidas" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "edital" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "edital_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"fonte" "fonte_edital" NOT NULL,
	"chave_fonte" text NOT NULL,
	"orgao_id" integer,
	"numero_processo" text,
	"modalidade" integer,
	"objeto" text NOT NULL,
	"informacao_complementar" text,
	"valor_estimado" numeric(14, 2),
	"sigiloso" boolean DEFAULT false NOT NULL,
	"srp" boolean DEFAULT false NOT NULL,
	"data_publicacao" timestamp with time zone,
	"data_abertura" timestamp with time zone,
	"data_encerramento" timestamp with time zone,
	"situacao" text,
	"link_portal" text,
	"municipio_ibge" integer,
	"uf" text,
	"hash_conteudo" text NOT NULL,
	"vinculado_a" integer,
	"bruto" jsonb,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edital_fonte_chave_fonte_unique" UNIQUE("fonte","chave_fonte")
);
--> statement-breakpoint
CREATE TABLE "edital_arquivo" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "edital_arquivo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"edital_id" integer NOT NULL,
	"tipo" text,
	"titulo" text,
	"url_origem" text,
	"chave_armazenamento" text,
	"tamanho" integer,
	"paginas" integer,
	"texto_extraido" text,
	"usou_ocr" boolean DEFAULT false NOT NULL,
	"baixado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "edital_item" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "edital_item_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"edital_id" integer NOT NULL,
	"numero" integer NOT NULL,
	"material_servico" "material_servico",
	"descricao" text NOT NULL,
	"quantidade" numeric(18, 4),
	"unidade" text,
	"valor_unitario_estimado" numeric(14, 2),
	"catalogo_codigo" text,
	"beneficio_me_epp" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edital_item_edital_id_numero_unique" UNIQUE("edital_id","numero")
);
--> statement-breakpoint
CREATE TABLE "orgao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "orgao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"cnpj" text NOT NULL,
	"razao_social" text NOT NULL,
	"esfera" "esfera",
	"poder" text,
	"tipo" "tipo_orgao" DEFAULT 'outro' NOT NULL,
	"municipio_ibge" integer,
	"uf" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orgao_cnpj_unique" UNIQUE("cnpj")
);
--> statement-breakpoint
CREATE TABLE "cnae_termo" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cnae_termo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"empresa_cnae_id" integer NOT NULL,
	"termo" text NOT NULL,
	"tipo" "tipo_termo" NOT NULL,
	"origem" "origem_termo" DEFAULT 'manual' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cnae_termo_empresa_cnae_id_termo_tipo_unique" UNIQUE("empresa_cnae_id","termo","tipo")
);
--> statement-breakpoint
CREATE TABLE "configuracao" (
	"empresa_id" integer PRIMARY KEY NOT NULL,
	"pesos" jsonb DEFAULT '{"encaixe":30,"me_epp":20,"distancia":15,"valor":15,"prazo":10,"documentos":10}'::jsonb NOT NULL,
	"corte_ficha" integer DEFAULT 60 NOT NULL,
	"limite_alerta_imediato" integer DEFAULT 80 NOT NULL,
	"hora_resumo" text DEFAULT '07:30' NOT NULL,
	"whatsapp_destino" text,
	"modalidades" integer[] DEFAULT '{4,6,8,12}' NOT NULL,
	"esferas" text[] DEFAULT '{"F","E","M","D"}' NOT NULL,
	"tipos_orgao" text[] DEFAULT '{"prefeitura","camara","autarquia","estado","federal","outro"}' NOT NULL,
	"teto_me_epp" numeric(14, 2),
	"teto_custo_ia_dia" numeric(10, 2) DEFAULT '5.00' NOT NULL,
	"intervalo_dispensas_min" integer DEFAULT 30 NOT NULL,
	"usar_lote" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "empresa" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empresa_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"cnpj" text,
	"razao_social" text NOT NULL,
	"nome_fantasia" text,
	"porte" "porte" NOT NULL,
	"municipio_base_ibge" integer,
	"raio_km" integer DEFAULT 150 NOT NULL,
	"valor_min" numeric(14, 2),
	"valor_max" numeric(14, 2),
	"contratos_simultaneos" integer,
	"atende_fora" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "empresa_cnae" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empresa_cnae_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"empresa_id" integer NOT NULL,
	"codigo" text NOT NULL,
	"descricao" text NOT NULL,
	"principal" boolean DEFAULT false NOT NULL,
	"tipo" "tipo_cnae" NOT NULL,
	"exige_compra" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "empresa_cnae_empresa_id_codigo_unique" UNIQUE("empresa_id","codigo")
);
--> statement-breakpoint
CREATE TABLE "municipio" (
	"codigo_ibge" integer PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"uf" text NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"populacao" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuario" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usuario_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email" text NOT NULL,
	"nome" text NOT NULL,
	"senha_hash" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "usuario_empresa" (
	"usuario_id" integer NOT NULL,
	"empresa_id" integer NOT NULL,
	"papel" "papel" DEFAULT 'dono' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_empresa_usuario_id_empresa_id_pk" PRIMARY KEY("usuario_id","empresa_id")
);
--> statement-breakpoint
CREATE TABLE "chamada_ia" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "chamada_ia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"empresa_id" integer,
	"finalidade" "finalidade_ia" NOT NULL,
	"modelo" text NOT NULL,
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_saida" integer DEFAULT 0 NOT NULL,
	"tokens_cache" integer DEFAULT 0 NOT NULL,
	"custo_usd" numeric(12, 6) DEFAULT '0' NOT NULL,
	"duracao_ms" integer,
	"sucesso" boolean NOT NULL,
	"erro" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classificacao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "classificacao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"edital_id" integer NOT NULL,
	"empresa_id" integer NOT NULL,
	"hash_entrada" text NOT NULL,
	"cnaes" jsonb NOT NULL,
	"tipo" text,
	"lote_misto" boolean DEFAULT false NOT NULL,
	"motivo" text,
	"modelo" text,
	"chamada_ia_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "classificacao_edital_id_empresa_id_hash_entrada_unique" UNIQUE("edital_id","empresa_id","hash_entrada")
);
--> statement-breakpoint
CREATE TABLE "ficha" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ficha_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"edital_id" integer NOT NULL,
	"nivel" "nivel_ficha" NOT NULL,
	"dados" jsonb NOT NULL,
	"modelo" text,
	"chamada_ia_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ficha_edital_id_nivel_unique" UNIQUE("edital_id","nivel")
);
--> statement-breakpoint
ALTER TABLE "alerta" ADD CONSTRAINT "alerta_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking" ADD CONSTRAINT "ranking_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking" ADD CONSTRAINT "ranking_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sugestao_termo" ADD CONSTRAINT "sugestao_termo_empresa_cnae_id_empresa_cnae_id_fk" FOREIGN KEY ("empresa_cnae_id") REFERENCES "public"."empresa_cnae"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triagem" ADD CONSTRAINT "triagem_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triagem" ADD CONSTRAINT "triagem_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diario_edicao" ADD CONSTRAINT "diario_edicao_fonte_diario_id_fonte_diario_id_fk" FOREIGN KEY ("fonte_diario_id") REFERENCES "public"."fonte_diario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fonte_diario" ADD CONSTRAINT "fonte_diario_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fonte_diario" ADD CONSTRAINT "fonte_diario_municipio_ibge_municipio_codigo_ibge_fk" FOREIGN KEY ("municipio_ibge") REFERENCES "public"."municipio"("codigo_ibge") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital" ADD CONSTRAINT "edital_orgao_id_orgao_id_fk" FOREIGN KEY ("orgao_id") REFERENCES "public"."orgao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital" ADD CONSTRAINT "edital_municipio_ibge_municipio_codigo_ibge_fk" FOREIGN KEY ("municipio_ibge") REFERENCES "public"."municipio"("codigo_ibge") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital" ADD CONSTRAINT "edital_vinculado_a_edital_id_fk" FOREIGN KEY ("vinculado_a") REFERENCES "public"."edital"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital_arquivo" ADD CONSTRAINT "edital_arquivo_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital_item" ADD CONSTRAINT "edital_item_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orgao" ADD CONSTRAINT "orgao_municipio_ibge_municipio_codigo_ibge_fk" FOREIGN KEY ("municipio_ibge") REFERENCES "public"."municipio"("codigo_ibge") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cnae_termo" ADD CONSTRAINT "cnae_termo_empresa_cnae_id_empresa_cnae_id_fk" FOREIGN KEY ("empresa_cnae_id") REFERENCES "public"."empresa_cnae"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracao" ADD CONSTRAINT "configuracao_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empresa" ADD CONSTRAINT "empresa_municipio_base_ibge_municipio_codigo_ibge_fk" FOREIGN KEY ("municipio_base_ibge") REFERENCES "public"."municipio"("codigo_ibge") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empresa_cnae" ADD CONSTRAINT "empresa_cnae_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_empresa" ADD CONSTRAINT "usuario_empresa_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_empresa" ADD CONSTRAINT "usuario_empresa_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chamada_ia" ADD CONSTRAINT "chamada_ia_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classificacao" ADD CONSTRAINT "classificacao_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classificacao" ADD CONSTRAINT "classificacao_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classificacao" ADD CONSTRAINT "classificacao_chamada_ia_id_chamada_ia_id_fk" FOREIGN KEY ("chamada_ia_id") REFERENCES "public"."chamada_ia"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ficha" ADD CONSTRAINT "ficha_edital_id_edital_id_fk" FOREIGN KEY ("edital_id") REFERENCES "public"."edital"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ficha" ADD CONSTRAINT "ficha_chamada_ia_id_chamada_ia_id_fk" FOREIGN KEY ("chamada_ia_id") REFERENCES "public"."chamada_ia"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ranking_empresa_nota_idx" ON "ranking" USING btree ("empresa_id","nota" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "edital_encerramento_idx" ON "edital" USING btree ("data_encerramento");--> statement-breakpoint
CREATE INDEX "edital_modalidade_idx" ON "edital" USING btree ("modalidade");--> statement-breakpoint
CREATE INDEX "edital_uf_municipio_idx" ON "edital" USING btree ("uf","municipio_ibge");--> statement-breakpoint
CREATE INDEX "municipio_uf_idx" ON "municipio" USING btree ("uf");--> statement-breakpoint
CREATE INDEX "chamada_ia_criado_em_idx" ON "chamada_ia" USING btree ("criado_em");