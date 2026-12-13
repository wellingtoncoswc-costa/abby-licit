import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { id, marcas } from "./comum.js";
import { municipio } from "./empresa.js";

export const esferaEnum = pgEnum("esfera", ["F", "E", "M", "D"]);
export const tipoOrgaoEnum = pgEnum("tipo_orgao", [
  "prefeitura",
  "camara",
  "autarquia",
  "estado",
  "federal",
  "outro",
]);
export const fonteEditalEnum = pgEnum("fonte_edital", ["pncp", "diario"]);
export const materialServicoEnum = pgEnum("material_servico", ["M", "S"]);

export const orgao = pgTable("orgao", {
  id: id(),
  cnpj: text("cnpj").notNull().unique(),
  razaoSocial: text("razao_social").notNull(),
  esfera: esferaEnum("esfera"),
  poder: text("poder"),
  tipo: tipoOrgaoEnum("tipo").notNull().default("outro"),
  municipioIbge: integer("municipio_ibge").references(() => municipio.codigoIbge),
  uf: text("uf"),
  ...marcas,
});

export const edital = pgTable(
  "edital",
  {
    id: id(),
    fonte: fonteEditalEnum("fonte").notNull(),
    chaveFonte: text("chave_fonte").notNull(),
    orgaoId: integer("orgao_id").references(() => orgao.id),
    numeroProcesso: text("numero_processo"),
    modalidade: integer("modalidade"),
    objeto: text("objeto").notNull(),
    informacaoComplementar: text("informacao_complementar"),
    valorEstimado: numeric("valor_estimado", { precision: 14, scale: 2 }),
    sigiloso: boolean("sigiloso").notNull().default(false),
    srp: boolean("srp").notNull().default(false),
    dataPublicacao: timestamp("data_publicacao", { withTimezone: true }),
    dataAbertura: timestamp("data_abertura", { withTimezone: true }),
    dataEncerramento: timestamp("data_encerramento", { withTimezone: true }),
    situacao: text("situacao"),
    // Última vez que a consulta de propostas em aberto trouxe este edital (T07).
    propostaAbertaEm: timestamp("proposta_aberta_em", { withTimezone: true }),
    linkPortal: text("link_portal"),
    municipioIbge: integer("municipio_ibge").references(() => municipio.codigoIbge),
    uf: text("uf"),
    hashConteudo: text("hash_conteudo").notNull(),
    vinculadoA: integer("vinculado_a").references((): AnyPgColumn => edital.id, {
      onDelete: "set null",
    }),
    bruto: jsonb("bruto"),
    ...marcas,
  },
  (t) => [
    unique().on(t.fonte, t.chaveFonte),
    index("edital_encerramento_idx").on(t.dataEncerramento),
    index("edital_modalidade_idx").on(t.modalidade),
    index("edital_uf_municipio_idx").on(t.uf, t.municipioIbge),
    // O índice GIN de trigramas em objeto sem acento está na migração 0001 (SQL à mão).
  ],
);

export const editalItem = pgTable(
  "edital_item",
  {
    id: id(),
    editalId: integer("edital_id")
      .notNull()
      .references(() => edital.id, { onDelete: "cascade" }),
    numero: integer("numero").notNull(),
    materialServico: materialServicoEnum("material_servico"),
    descricao: text("descricao").notNull(),
    quantidade: numeric("quantidade", { precision: 18, scale: 4 }),
    unidade: text("unidade"),
    valorUnitarioEstimado: numeric("valor_unitario_estimado", { precision: 14, scale: 2 }),
    catalogoCodigo: text("catalogo_codigo"),
    beneficioMeEpp: text("beneficio_me_epp"),
    ...marcas,
  },
  (t) => [unique().on(t.editalId, t.numero)],
);

export const editalArquivo = pgTable("edital_arquivo", {
  id: id(),
  editalId: integer("edital_id")
    .notNull()
    .references(() => edital.id, { onDelete: "cascade" }),
  tipo: text("tipo"),
  titulo: text("titulo"),
  urlOrigem: text("url_origem"),
  chaveArmazenamento: text("chave_armazenamento"),
  tamanho: integer("tamanho"),
  paginas: integer("paginas"),
  textoExtraido: text("texto_extraido"),
  usouOcr: boolean("usou_ocr").notNull().default(false),
  baixadoEm: timestamp("baixado_em", { withTimezone: true }),
  ...marcas,
});
