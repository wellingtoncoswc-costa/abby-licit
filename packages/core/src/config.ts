import { z } from "zod";

const esquema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  S3_ENDPOINT: z.string().min(1),
  S3_REGIAO: z.string().default("us-east-1"),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().optional(),
  IA_MODELO_TRIAGEM: z.string().min(1),
  IA_MODELO_LEITURA: z.string().min(1),
  /** Do @BotFather. Sem ele, os alertas ficam desligados. */
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  SESSAO_SEGREDO: z.string().min(32, "deve ter ao menos 32 caracteres"),
  FUSO: z.string().default("America/Bahia"),
  WEB_ORIGEM: z.string().default("http://localhost:5173"),
  API_PORTA: z.coerce.number().int().default(3000),
});

export type Config = z.infer<typeof esquema>;

/** Lê e valida as variáveis de ambiente; falha cedo listando tudo o que falta. */
export function lerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = esquema.safeParse(env);
  if (r.success) return r.data;
  const problemas = r.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Configuração inválida. Confira o .env (veja .env.example):\n${problemas}`);
}
