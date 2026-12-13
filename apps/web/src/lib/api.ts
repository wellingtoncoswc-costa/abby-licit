export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

/** Chama a API (mesmo endereço, prefixo /api) com o cookie de sessão; erros viram ErroApi em português. */
export async function api<T = unknown>(caminho: string, opcoes: { method?: string; corpo?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${caminho}`, {
      method: opcoes.method ?? "GET",
      credentials: "include",
      headers: opcoes.corpo === undefined ? undefined : { "content-type": "application/json" },
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
    });
  } catch {
    throw new ErroApi(0, "sem_conexao", "Sem conexão com o servidor.");
  }
  if (r.status === 204) return undefined as T;
  const json = await r.json().catch(() => null);
  if (!r.ok) {
    throw new ErroApi(r.status, json?.erro?.codigo ?? "erro", json?.erro?.mensagem ?? "Algo deu errado. Tente de novo.");
  }
  return json as T;
}
