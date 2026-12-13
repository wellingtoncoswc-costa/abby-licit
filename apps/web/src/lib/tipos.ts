import type { cnaeTermo, configuracao, empresa, empresaCnae, fonteDiario } from "@abby-licit/db";

// Só tipos (apagados na compilação): o painel não leva código do banco. Datas chegam como texto no JSON.
export type Empresa = typeof empresa.$inferSelect;
export type Cnae = typeof empresaCnae.$inferSelect;
export type Termo = typeof cnaeTermo.$inferSelect;
export type Configuracao = typeof configuracao.$inferSelect;
export type FonteDiario = typeof fonteDiario.$inferSelect;
export type Usuario = { id: number; nome: string; email: string };
export type MunicipioBusca = { codigoIbge: number; nome: string; uf: string };
