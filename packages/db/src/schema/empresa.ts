import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { id, marcas } from "./comum.js";

export const porteEnum = pgEnum("porte", ["ME", "EPP", "MEI"]);
export const papelEnum = pgEnum("papel", ["dono", "membro"]);
export const tipoCnaeEnum = pgEnum("tipo_cnae", [
  "servico_presencial",
  "servico_remoto",
  "equipamento",
]);
export const tipoTermoEnum = pgEnum("tipo_termo", ["incluir", "excluir"]);
export const origemTermoEnum = pgEnum("origem_termo", ["manual", "feedback", "seed"]);

export const usuario = pgTable("usuario", {
  id: id(),
  email: text("email").notNull().unique(),
  nome: text("nome").notNull(),
  senhaHash: text("senha_hash").notNull(),
  ativo: boolean("ativo").notNull().default(true),
  ...marcas,
});

export const empresa = pgTable("empresa", {
  id: id(),
  cnpj: text("cnpj"),
  razaoSocial: text("razao_social").notNull(),
  nomeFantasia: text("nome_fantasia"),
  porte: porteEnum("porte").notNull(),
  municipioBaseIbge: integer("municipio_base_ibge").references(() => municipio.codigoIbge),
  raioKm: integer("raio_km").notNull().default(150),
  valorMin: numeric("valor_min", { precision: 14, scale: 2 }),
  valorMax: numeric("valor_max", { precision: 14, scale: 2 }),
  contratosSimultaneos: integer("contratos_simultaneos"),
  atendeFora: boolean("atende_fora").notNull().default(false),
  ...marcas,
});

export const usuarioEmpresa = pgTable(
  "usuario_empresa",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    empresaId: integer("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "cascade" }),
    papel: papelEnum("papel").notNull().default("dono"),
    ...marcas,
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.empresaId] })],
);

export const empresaCnae = pgTable(
  "empresa_cnae",
  {
    id: id(),
    empresaId: integer("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "cascade" }),
    codigo: text("codigo").notNull(),
    descricao: text("descricao").notNull(),
    principal: boolean("principal").notNull().default(false),
    tipo: tipoCnaeEnum("tipo").notNull(),
    exigeCompra: boolean("exige_compra").notNull().default(false),
    ...marcas,
  },
  (t) => [unique().on(t.empresaId, t.codigo)],
);

export const cnaeTermo = pgTable(
  "cnae_termo",
  {
    id: id(),
    empresaCnaeId: integer("empresa_cnae_id")
      .notNull()
      .references(() => empresaCnae.id, { onDelete: "cascade" }),
    termo: text("termo").notNull(),
    tipo: tipoTermoEnum("tipo").notNull(),
    origem: origemTermoEnum("origem").notNull().default("manual"),
    ativo: boolean("ativo").notNull().default(true),
    ...marcas,
  },
  (t) => [unique().on(t.empresaCnaeId, t.termo, t.tipo)],
);

export const PESOS_PADRAO = {
  encaixe: 30,
  me_epp: 20,
  distancia: 15,
  valor: 15,
  prazo: 10,
  documentos: 10,
};

export const FAIXAS_FRETE_PADRAO = [
  { ateKm: 50, nota: 1 },
  { ateKm: 150, nota: 0.7 },
  { ateKm: 400, nota: 0.4 },
];

export const configuracao = pgTable("configuracao", {
  empresaId: integer("empresa_id")
    .primaryKey()
    .references(() => empresa.id, { onDelete: "cascade" }),
  pesos: jsonb("pesos").$type<Record<string, number>>().notNull().default(PESOS_PADRAO),
  corteFicha: integer("corte_ficha").notNull().default(60),
  limiteAlertaImediato: integer("limite_alerta_imediato").notNull().default(80),
  horaResumo: text("hora_resumo").notNull().default("07:30"),
  // Chat do Telegram que recebe os alertas e pode mandar comandos; sem ele, nada é enviado.
  telegramChatId: text("telegram_chat_id"),
  modalidades: integer("modalidades").array().notNull().default([4, 6, 8, 12]),
  esferas: text("esferas").array().notNull().default(["F", "E", "M", "D"]),
  tiposOrgao: text("tipos_orgao")
    .array()
    .notNull()
    .default(["prefeitura", "camara", "autarquia", "estado", "federal", "outro"]),
  tetoMeEpp: numeric("teto_me_epp", { precision: 14, scale: 2 }),
  // Nota do critério de distância de equipamento: frete estimado por faixa de km; além da última, zero.
  faixasFrete: jsonb("faixas_frete")
    .$type<{ ateKm: number; nota: number }[]>()
    .notNull()
    .default(FAIXAS_FRETE_PADRAO),
  // Provisório até o spike definir o teto (ver docs/plano/decisoes.md).
  tetoCustoIaDia: numeric("teto_custo_ia_dia", { precision: 10, scale: 2 }).notNull().default("5.00"),
  // Vigilância dos diários: alerta de sistema depois de tantas falhas seguidas ou tantos dias úteis sem edição nova.
  diarioFalhasMax: integer("diario_falhas_max").notNull().default(3),
  diarioDiasSemEdicao: integer("diario_dias_sem_edicao").notNull().default(5),
  intervaloDispensasMin: integer("intervalo_dispensas_min").notNull().default(30),
  usarLote: boolean("usar_lote").notNull().default(false),
  ...marcas,
});

export const municipio = pgTable(
  "municipio",
  {
    codigoIbge: integer("codigo_ibge").primaryKey(),
    nome: text("nome").notNull(),
    uf: text("uf").notNull(),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    populacao: integer("populacao"),
    ...marcas,
  },
  (t) => [index("municipio_uf_idx").on(t.uf)],
);
