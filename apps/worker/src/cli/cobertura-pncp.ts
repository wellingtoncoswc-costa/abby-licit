import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ClientePncp } from "@abby-licit/core";

// Mede, para cada cidade de docs/diarios/cidades-regiao.csv, quantas contratações o PNCP tem nos últimos N dias,
// por modalidade. Uma chamada por cidade e modalidade, em fila e com pausa (regras do CLAUDE.md para o PNCP).
const { values } = parseArgs({
  options: {
    dias: { type: "string", default: "90" },
    "ate-km": { type: "string", default: "100000" },
    entrada: { type: "string", default: "../../docs/diarios/cidades-regiao.csv" },
    saida: { type: "string", default: "../../docs/diarios/cobertura-pncp.csv" },
  },
});
const MODALIDADES = [
  [6, "pregao"],
  [4, "concorrencia"],
  [8, "dispensa"],
  [12, "credenciamento"],
] as const;
const PAUSA_MS = 2500;
/** O PNCP responde 429 com facilidade; o que falhar na primeira volta é tentado de novo, com mais calma, depois de uma espera. */
const PAUSA_REPETICAO_MS = 6000;
const ESPERA_ANTES_DA_REPETICAO_MS = 90_000;
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const aaaammdd = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");

const hoje = new Date();
const inicio = new Date(hoje.getTime() - Number(values.dias) * 86_400_000);
const cidades = readFileSync(values.entrada!, "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((l) => l.split(","))
  .map(([codigo, nome, uf, , , km]) => ({ codigo: codigo!, nome: nome!, uf: uf!, km: Number(km) }))
  .filter((c) => c.km <= Number(values["ate-km"]));

const cliente = new ClientePncp({ log: (m) => console.error(m) });
const medidas = new Map<string, number>(); // "codigo/modalidade" -> total (ausente = não medido)

async function medir(codigoCidade: string, modalidade: number, pausa: number) {
  try {
    medidas.set(
      `${codigoCidade}/${modalidade}`,
      await cliente.contar("/v1/contratacoes/publicacao", {
        dataInicial: aaaammdd(inicio),
        dataFinal: aaaammdd(hoje),
        codigoModalidadeContratacao: modalidade,
        codigoMunicipioIbge: codigoCidade,
      }),
    );
  } catch (e) {
    console.error(`${codigoCidade} modalidade ${modalidade}: ${(e as Error).message.slice(0, 80)}`);
  }
  await dormir(pausa);
}

let n = 0;
for (const c of cidades) {
  for (const [modalidade] of MODALIDADES) await medir(c.codigo, modalidade, PAUSA_MS);
  if (++n % 10 === 0) console.error(`${n}/${cidades.length} cidades`);
}
const faltam = cidades.flatMap((c) => MODALIDADES.filter(([m]) => !medidas.has(`${c.codigo}/${m}`)).map(([m]) => [c.codigo, m] as const));
if (faltam.length > 0) {
  console.error(`${faltam.length} medidas falharam; nova tentativa em ${ESPERA_ANTES_DA_REPETICAO_MS / 1000} s`);
  await dormir(ESPERA_ANTES_DA_REPETICAO_MS);
  for (const [codigo, m] of faltam) await medir(codigo, m, PAUSA_REPETICAO_MS);
}

const linhas = ["codigo_ibge,nome,uf,distancia_km,pregao,concorrencia,dispensa,credenciamento,total"];
for (const c of cidades) {
  const v = MODALIDADES.map(([m]) => medidas.get(`${c.codigo}/${m}`) ?? -1);
  linhas.push([c.codigo, c.nome, c.uf, c.km, ...v, v.some((x) => x < 0) ? -1 : v.reduce((a, b) => a + b, 0)].join(","));
}
writeFileSync(values.saida!, `${linhas.join("\n")}\n`);
console.error(`Pronto: ${values.saida}`);
