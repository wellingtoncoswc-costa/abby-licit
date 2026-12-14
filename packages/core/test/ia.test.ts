import { describe, expect, it } from "vitest";
import { z } from "zod";
import { calcularCusto, chamar, enviarLote, ErroIa, ErroTetoIa, lerLote, type ArmazemIa, type RegistroChamada, type SdkIa } from "../src/index.js";

const schema = z.object({ tipo: z.enum(["servico", "equipamento"]), motivo: z.string() });
const MODELO = "claude-haiku-5-5";

function armazemFalso(gasto = "0", teto = "5.00") {
  const registros: RegistroChamada[] = [];
  const alertas: string[] = [];
  const a: ArmazemIa = {
    registrar: async (c) => registros.push(c),
    gastoDoDia: async () => String(registros.reduce((s, r) => s + Number(r.custoUsd), Number(gasto))),
    tetoDoDia: async () => teto,
    alertarUmaVez: async (_e, chave) => void (alertas.includes(chave) || alertas.push(chave)),
  };
  return { a, registros, alertas };
}

const resposta = (texto: string, usage = { input_tokens: 1000, output_tokens: 100 }, stop = "end_turn") => ({
  content: [{ type: "text", text: texto }],
  stop_reason: stop,
  usage,
});

function sdkFalso(r: ReturnType<typeof resposta> | Error, chamadas: Record<string, unknown>[] = []): SdkIa {
  return {
    messages: {
      create: async (p) => {
        chamadas.push(p);
        if (r instanceof Error) throw r;
        return r;
      },
      batches: {
        create: async () => ({ id: "lote1" }),
        retrieve: async () => ({ processing_status: "ended" }),
        results: async () =>
          (async function* () {
            yield { custom_id: "a", result: { type: "succeeded", message: resposta('{"tipo":"servico","motivo":"ok"}') } };
            yield { custom_id: "b", result: { type: "succeeded", message: resposta("não é json") } };
            yield { custom_id: "c", result: { type: "expired" } };
          })(),
      },
    },
  };
}

const pedido = { finalidade: "classificacao" as const, modelo: MODELO, sistema: "Sistema", entrada: "Edital", schema, empresaId: 1 };

describe("calcularCusto", () => {
  it("bate com a tabela: Haiku 1000 entrada + 100 saída", () => {
    // (1000 × 0,10 + 100 × 0,50) / 1e6
    expect(calcularCusto(MODELO, { entrada: 1000, saida: 100, cacheLido: 0, cacheCriado: 0 })).toBe("0.000150");
  });
  it("cache lido custa 10% e lote metade", () => {
    const uso = { entrada: 0, saida: 0, cacheLido: 1_000_000, cacheCriado: 0 };
    expect(calcularCusto("claude-sonnet-5-5", uso)).toBe("0.200000");
    expect(calcularCusto("claude-sonnet-5-5", uso, true)).toBe("0.100000");
  });
  it("modelo fora da tabela falha em vez de custar zero", () => {
    expect(() => calcularCusto("outro", { entrada: 1, saida: 1, cacheLido: 0, cacheCriado: 0 })).toThrow(/sem preço/);
  });
});

describe("chamar", () => {
  it("devolve o objeto validado e grava a chamada com tokens e custo", async () => {
    const { a, registros } = armazemFalso();
    const enviados: Record<string, unknown>[] = [];
    const r = await chamar({ sdk: sdkFalso(resposta('{"tipo":"equipamento","motivo":"notebooks"}'), enviados), armazem: a }, pedido);
    expect(r).toEqual({ tipo: "equipamento", motivo: "notebooks" });
    expect(registros).toHaveLength(1);
    expect(registros[0]).toMatchObject({ sucesso: true, custoUsd: "0.000150", uso: { entrada: 1000, saida: 100 } });
    // bloco de sistema com cache e saída estruturada
    expect(enviados[0]).toMatchObject({ system: [{ cache_control: { type: "ephemeral" } }], output_config: { format: { type: "json_schema" } } });
  });

  it("resposta fora do formato vira ErroIa, e a chamada cobrada fica registrada como falha", async () => {
    const { a, registros } = armazemFalso();
    await expect(chamar({ sdk: sdkFalso(resposta('{"tipo":"outro","motivo":"x"}')), armazem: a }, pedido)).rejects.toBeInstanceOf(ErroIa);
    expect(registros[0]).toMatchObject({ sucesso: false, custoUsd: "0.000150" });
    expect(registros[0]?.erro).toContain("fora do formato");
  });

  it("recusa e corte por tokens são erros tratados", async () => {
    const { a } = armazemFalso();
    await expect(chamar({ sdk: sdkFalso(resposta("", undefined, "refusal")), armazem: a }, pedido)).rejects.toThrow(/recusou/);
    await expect(chamar({ sdk: sdkFalso(resposta("{", undefined, "max_tokens")), armazem: a }, pedido)).rejects.toThrow(/cortada/);
  });

  it("erro do SDK é registrado sem custo", async () => {
    const { a, registros } = armazemFalso();
    await expect(chamar({ sdk: sdkFalso(new Error("HTTP 529")), armazem: a }, pedido)).rejects.toThrow(/HTTP 529/);
    expect(registros[0]).toMatchObject({ sucesso: false, custoUsd: "0.000000" });
  });

  it("teto atingido bloqueia a chamada sem chamar a API", async () => {
    const { a, registros } = armazemFalso("5.00", "5.00");
    const enviados: Record<string, unknown>[] = [];
    await expect(chamar({ sdk: sdkFalso(resposta("{}"), enviados), armazem: a }, pedido)).rejects.toBeInstanceOf(ErroTetoIa);
    expect(enviados).toHaveLength(0);
    expect(registros).toHaveLength(0);
  });

  it("estimativa que estoura o teto também bloqueia", async () => {
    const { a } = armazemFalso("4.90", "5.00");
    await expect(chamar({ sdk: sdkFalso(resposta("{}")), armazem: a }, { ...pedido, estimativaUsd: 0.2 })).rejects.toBeInstanceOf(ErroTetoIa);
  });

  it("alerta de sistema ao chegar a 80% e a 100%, uma chave por dia", async () => {
    const { a, alertas } = armazemFalso("3.99", "5.00");
    const deps = { sdk: sdkFalso(resposta('{"tipo":"servico","motivo":"m"}', { input_tokens: 2_000_000, output_tokens: 0 })), armazem: a, hoje: () => "2026-12-13" };
    await chamar(deps, { ...pedido, modelo: "claude-opus-5-5" }); // +US$ 8: passa de 100%
    expect(alertas).toEqual(["teto-ia-100-2026-12-13"]);
  });
});

describe("lote", () => {
  it("envia e lê: valida cada item e grava custo de lote", async () => {
    const { a, registros } = armazemFalso();
    const deps = { sdk: sdkFalso(resposta("")), armazem: a };
    expect(await enviarLote(deps, { ...pedido, itens: [{ id: "a", entrada: "x" }] })).toBe("lote1");
    const r = await lerLote(deps, "lote1", pedido);
    expect(r).toEqual([
      { id: "a", dados: { tipo: "servico", motivo: "ok" } },
      { id: "b", erro: expect.stringContaining("JSON") },
      { id: "c", erro: "item do lote expired" },
    ]);
    expect(registros.map((x) => x.custoUsd)).toEqual(["0.000075", "0.000075", "0.000000"]);
  });

  it("lote em andamento devolve null", async () => {
    const sdk = sdkFalso(resposta(""));
    sdk.messages.batches.retrieve = async () => ({ processing_status: "in_progress" });
    expect(await lerLote({ sdk, armazem: armazemFalso().a }, "lote1", pedido)).toBeNull();
  });
});
