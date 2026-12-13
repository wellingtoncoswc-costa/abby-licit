import { randomBytes } from "node:crypto";
import type { Redis } from "ioredis";

export const VALIDADE_SESSAO_S = 30 * 24 * 3600;

export interface Sessoes {
  criar(usuarioId: number): Promise<string>;
  ler(id: string): Promise<number | null>;
  apagar(id: string): Promise<void>;
}

const novoId = () => randomBytes(32).toString("base64url");

export class SessoesRedis implements Sessoes {
  constructor(private redis: Redis) {}
  async criar(usuarioId: number) {
    const id = novoId();
    await this.redis.set(`sessao:${id}`, String(usuarioId), "EX", VALIDADE_SESSAO_S);
    return id;
  }
  async ler(id: string) {
    const v = await this.redis.get(`sessao:${id}`);
    return v ? Number(v) : null;
  }
  async apagar(id: string) {
    await this.redis.del(`sessao:${id}`);
  }
}

/** Para testes. */
export class SessoesMemoria implements Sessoes {
  private mapa = new Map<string, number>();
  async criar(usuarioId: number) {
    const id = novoId();
    this.mapa.set(id, usuarioId);
    return id;
  }
  async ler(id: string) {
    return this.mapa.get(id) ?? null;
  }
  async apagar(id: string) {
    this.mapa.delete(id);
  }
}
