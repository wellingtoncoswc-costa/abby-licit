import { normalizar } from "../texto/normalizar.js";

export type TipoOrgao = "prefeitura" | "camara" | "autarquia" | "estado" | "federal" | "outro";

export interface DadosOrgao {
  /** `esferaId` do PNCP: F federal, E estadual, M municipal, D distrital. */
  esfera: "F" | "E" | "M" | "D" | null;
  /** `poderId` do PNCP: E executivo, L legislativo, J judiciário. */
  poder: string | null;
  razaoSocial: string;
}

const CAMARA = /\b(camara|assembleia legislativa)\b/;
const AUTARQUIA = /\b(autarquia|servico autonomo|instituto|fundacao|saae)\b/;
const CONSORCIO = /\bconsorcio\b/;

/** Regras simples, em ordem: câmara, consórcio, autarquia, depois pela esfera. */
export function classificarOrgao({ esfera, poder, razaoSocial }: DadosOrgao): TipoOrgao {
  const nome = normalizar(razaoSocial);
  if (esfera === "M" && (poder?.toUpperCase() === "L" || CAMARA.test(nome))) return "camara";
  if (CONSORCIO.test(nome)) return "outro";
  if (AUTARQUIA.test(nome)) return "autarquia";
  if (esfera === "M") return "prefeitura";
  if (esfera === "E" || esfera === "D") return "estado";
  if (esfera === "F") return "federal";
  return "outro";
}
