import Anthropic from "@anthropic-ai/sdk";

/** A parte do SDK que o sistema usa; os testes entregam um falso com este formato. */
export interface SdkIa {
  messages: {
    create(p: Record<string, unknown>): Promise<RespostaIa>;
    batches: {
      create(p: { requests: Record<string, unknown>[] }): Promise<{ id: string }>;
      retrieve(id: string): Promise<{ processing_status: string }>;
      results(id: string): Promise<AsyncIterable<{ custom_id: string; result: { type: string; message?: RespostaIa } }>>;
    };
  };
}

export interface RespostaIa {
  content: { type: string; text?: string }[];
  stop_reason: string | null;
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
}

/** O SDK já repete 408, 429 e 5xx com espera crescente; aqui só fixamos tentativas e prazo. */
export function criarSdk(apiKey: string): SdkIa {
  return new Anthropic({ apiKey, maxRetries: 3, timeout: 120_000 }) as unknown as SdkIa;
}
