import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { Config } from "./config.js";

export interface Armazenamento {
  put(chave: string, corpo: Uint8Array, tipo?: string): Promise<void>;
  get(chave: string): Promise<Uint8Array>;
}

/** S3 (MinIO em desenvolvimento). ponytail: sem URL assinada até a tela precisar abrir o arquivo (T19). */
export function criarArmazenamentoS3(c: Pick<Config, "S3_ENDPOINT" | "S3_REGIAO" | "S3_BUCKET" | "S3_ACCESS_KEY" | "S3_SECRET_KEY">): Armazenamento {
  const s3 = new S3Client({
    endpoint: c.S3_ENDPOINT,
    region: c.S3_REGIAO,
    forcePathStyle: true,
    credentials: { accessKeyId: c.S3_ACCESS_KEY, secretAccessKey: c.S3_SECRET_KEY },
  });
  return {
    async put(chave, corpo, tipo) {
      await s3.send(new PutObjectCommand({ Bucket: c.S3_BUCKET, Key: chave, Body: corpo, ContentType: tipo }));
    },
    async get(chave) {
      const r = await s3.send(new GetObjectCommand({ Bucket: c.S3_BUCKET, Key: chave }));
      return r.Body!.transformToByteArray();
    },
  };
}
