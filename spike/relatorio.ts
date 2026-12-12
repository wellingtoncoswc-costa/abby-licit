/** Monta o relatório em Markdown com as tabelas do spike. */
import { mediaPorDia, mediaPorDiaUtil, type Resumo } from "./analise.js";
import type { Projecao, MedidaTokens } from "./custo.js";
import type { ResultadoColeta } from "./pncp.js";

export interface ExecucaoModalidade {
  consulta: "publicadas" | "propostas";
  modalidade: string;
  resultado: Omit<ResultadoColeta, "registros"> & { recebidos: number };
}

export interface DadosRelatorio {
  geradoEm: string;
  janela: { inicio: string; fim: string; dias: number };
  execucoes: ExecucaoModalidade[];
  resumo: Resumo;
  propostas?: { total: number; porModalidade: Record<string, number>; passaram: number; naRegiao: number; dispensasQuePassaram: number };
  tokens: MedidaTokens;
  projecoes: Projecao[];
  cambio?: number;
  comparacao?: { comparados: number; iguais: number; diferentes: { objeto: string; menor: string; maior: string }[] };
  recusas?: number;
  errosIA?: number;
  observacoes: string[];
}

const int = (n: number) => Math.round(n).toLocaleString("pt-BR");
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "–");
function usd(n: number): string {
  const casas = n === 0 ? 2 : n < 0.01 ? 6 : n < 1 ? 4 : 2;
  return `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}`;
}
const seg = (ms: number) => `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;

function tabela(cab: string[], linhas: (string | number)[][]): string {
  const l = [`| ${cab.join(" | ")} |`, `| ${cab.map(() => "---").join(" | ")} |`];
  for (const row of linhas) l.push(`| ${row.join(" | ")} |`);
  return l.join("\n");
}

export function gerarRelatorio(d: DadosRelatorio): string {
  const r = d.resumo;
  const out: string[] = [];
  out.push(`# Spike do PNCP: volume e custo da IA`);
  out.push("");
  out.push(`Gerado em ${d.geradoEm}. Janela de publicação: ${d.janela.inicio} a ${d.janela.fim} (${d.janela.dias} dias).`);
  out.push("");

  // Resumo de uma linha para decidir o teto.
  const menor = d.projecoes[0];
  out.push("## Resumo");
  out.push("");
  out.push(`- **Publicadas no PNCP:** ${int(mediaPorDia(r.total, d.janela.dias))} por dia corrido em média, ${int(mediaPorDiaUtil(r, r.porDia))} por dia útil.`);
  out.push(`- **Passaram no filtro por termos:** ${int(r.filtro.passaram)} de ${int(r.total)} (${pct(r.filtro.passaram, r.total)}), ${int(mediaPorDiaUtil(r, r.filtro.porDia))} por dia útil.`);
  if (menor) {
    out.push(
      `- **Custo da triagem com ${menor.modelo.nome}:** ${usd(menor.custoPorDia)} por dia útil e ${usd(menor.custoPorMes)} por mês (tokens ${d.tokens.origem}).`,
    );
  }
  out.push("");

  out.push("## Coleta");
  out.push("");
  out.push(
    tabela(
      ["Consulta", "Modalidade", "Recebidos", "Total informado", "Páginas", "Falhas", "Novas tentativas", "Duração"],
      d.execucoes.map((e) => [
        e.consulta,
        e.modalidade,
        int(e.resultado.recebidos),
        int(e.resultado.totalRegistrosInformado),
        e.resultado.paginasLidas,
        e.resultado.falhas.length,
        e.resultado.novasTentativas,
        seg(e.resultado.duracaoMs),
      ]),
    ),
  );
  const totalMs = d.execucoes.reduce((s, e) => s + e.resultado.duracaoMs, 0);
  const falhas = d.execucoes.flatMap((e) => e.resultado.falhas);
  out.push("");
  out.push(`Coleta completa em ${seg(totalMs)}. ${falhas.length ? `${falhas.length} página(s) falharam depois de todas as tentativas:` : "Nenhuma página falhou."}`);
  for (const f of falhas.slice(0, 10)) out.push(`- ${f.status ?? "sem resposta"}: ${f.erro.slice(0, 120)} (${f.url})`);
  out.push("");

  out.push("## Volume por dia e modalidade (publicadas)");
  out.push("");
  const mods = Object.keys(r.porModalidade).sort();
  out.push(
    tabela(
      ["Dia", ...mods, "Total", "Passaram no filtro"],
      r.dias.map((dia) => [dia, ...mods.map((m) => int(r.porDiaModalidade[dia]?.[m] ?? 0)), int(r.porDia[dia] ?? 0), int(r.filtro.porDia[dia] ?? 0)]),
    ),
  );
  out.push("");

  out.push("## Esfera, valor sigiloso e objeto genérico");
  out.push("");
  out.push(
    tabela(
      ["Item", "Quantidade", "% do total"],
      [
        ...Object.entries(r.porEsfera)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => [`Esfera ${k}`, int(v), pct(v, r.total)]),
        ["Valor zero ou sigiloso", int(r.sigilosos), pct(r.sigilosos, r.total)],
        ["Objeto genérico", int(r.genericos), pct(r.genericos, r.total)],
        ["Órgão na região de Itabela", int(r.naRegiaoTotal), pct(r.naRegiaoTotal, r.total)],
      ],
    ),
  );
  out.push("");

  out.push("## Filtro por termos");
  out.push("");
  out.push(
    tabela(
      ["Recorte", "Quantidade", "% das publicadas"],
      [
        ["Passaram no filtro", int(r.filtro.passaram), pct(r.filtro.passaram, r.total)],
        ["Equipamentos (Brasil todo)", int(r.filtro.equipamento), pct(r.filtro.equipamento, r.total)],
        ["Serviço remoto (Brasil todo)", int(r.filtro.servicoRemoto), pct(r.filtro.servicoRemoto, r.total)],
        ["Serviço presencial na região", int(r.filtro.servicoRegional), pct(r.filtro.servicoRegional, r.total)],
        ["Serviço presencial fora da região (descartados)", int(r.filtro.presencialForaDaRegiao), pct(r.filtro.presencialForaDaRegiao, r.total)],
      ],
    ),
  );
  out.push("");
  out.push(
    tabela(
      ["CNAE", "Editais que casaram"],
      Object.entries(r.filtro.porCnae)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => [k, int(v)]),
    ),
  );
  out.push("");
  out.push("Um edital pode casar com mais de um CNAE, então a soma da tabela pode passar do total.");
  out.push("");

  if (d.propostas) {
    const p = d.propostas;
    out.push("## Propostas em aberto");
    out.push("");
    out.push(
      tabela(
        ["Modalidade", "Com propostas em aberto"],
        Object.entries(p.porModalidade).map(([k, v]) => [k, int(v)]),
      ),
    );
    out.push("");
    out.push(`${int(p.passaram)} das ${int(p.total)} em aberto passam no filtro por termos (${int(p.dispensasQuePassaram)} delas são dispensas); ${int(p.naRegiao)} são de órgãos da região de Itabela.`);
    out.push("");
  }

  out.push("## Tokens por edital");
  out.push("");
  const origem = {
    contados: "contados pelo endpoint de contagem de tokens; a saída é estimada",
    medidos: "medidos em chamadas reais de classificação",
    estimados: "estimados pelo tamanho do texto, sem credencial da API, e por isso sujeitos a erro",
  }[d.tokens.origem];
  out.push(`Entrada média de ${int(d.tokens.entrada)} tokens e saída média de ${int(d.tokens.saida)} tokens, numa amostra de ${int(d.tokens.amostra)} editais (${origem}).`);
  out.push("");

  out.push("## Custo projetado da triagem");
  out.push("");
  const cab = ["Modelo", "Por 1.000 editais", "Por dia útil", "Por mês", "Por mês em lote (50%)"];
  if (d.cambio) cab.push(`Por mês em R$ (câmbio ${d.cambio})`);
  out.push(
    tabela(
      cab,
      d.projecoes.map((p) => {
        const row = [p.modelo.nome, usd(p.custoPorEdital * 1000), usd(p.custoPorDia), usd(p.custoPorMes), usd(p.custoPorMesLote)];
        if (d.cambio) row.push(`R$ ${(p.custoPorMes * d.cambio).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`);
        return row;
      }),
    ),
  );
  out.push("");
  out.push("Por dia útil usa a média dos dias úteis da janela; por mês usa a média de todos os dias da janela vezes 30.");
  out.push("");

  if (d.comparacao) {
    const c = d.comparacao;
    out.push("## Modelo menor contra modelo maior");
    out.push("");
    out.push(`Os dois modelos deram os mesmos CNAEs (encaixe alto ou médio) em ${c.iguais} de ${c.comparados} editais (${pct(c.iguais, c.comparados)}).`);
    if (c.diferentes.length) {
      out.push("");
      out.push(tabela(["Objeto", "Menor", "Maior"], c.diferentes.slice(0, 15).map((x) => [x.objeto.slice(0, 120).replace(/\|/g, "/"), x.menor, x.maior])));
    }
    out.push("");
  }
  if (d.recusas || d.errosIA) {
    out.push(`Chamadas recusadas pelo modelo: ${d.recusas ?? 0}. Chamadas com erro: ${d.errosIA ?? 0}.`);
    out.push("");
  }

  if (d.observacoes.length) {
    out.push("## Observações");
    out.push("");
    for (const o of d.observacoes) out.push(`- ${o}`);
    out.push("");
  }

  out.push("## Decisão pendente");
  out.push("");
  out.push("Defina o teto de custo diário da IA. Se o custo por dia útil passar do teto, o filtro por termos e valor fica mais estrito antes da etapa 4.");
  out.push("");
  return out.join("\n");
}
