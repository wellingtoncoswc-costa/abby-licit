ALTER TABLE "configuracao" ADD COLUMN "diario_falhas_max" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "configuracao" ADD COLUMN "diario_dias_sem_edicao" integer DEFAULT 5 NOT NULL;