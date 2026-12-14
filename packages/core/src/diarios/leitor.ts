export interface Edicao {
  /** AAAA-MM-DD */
  data: string;
  numero: string | null;
  url: string;
}

/** Um leitor por formato de diário (a plataforma que publica), não por cidade. */
export interface LeitorDiario {
  formato: string;
  /** Edições publicadas desde `desde`, das mais antigas às mais novas. */
  listarEdicoes(fonte: { url: string }, desde: Date): Promise<Edicao[]>;
  /** O PDF da edição. */
  baixar(edicao: Edicao): Promise<Uint8Array>;
}

const leitores = new Map<string, LeitorDiario>();

export function registrarLeitor(l: LeitorDiario) {
  leitores.set(l.formato, l);
}

export function leitorDoFormato(formato: string | null): LeitorDiario {
  const l = formato ? leitores.get(formato) : undefined;
  if (!l) throw new Error(`Nenhum leitor de diário para o formato "${formato ?? "não definido"}".`);
  return l;
}

/** Um edital que a fonte já entrega estruturado (sem PDF para ler). */
export interface EditalEstruturado {
  /** Identificador estável na fonte; vira parte da chave do edital. */
  chave: string;
  numeroProcesso: string | null;
  /** Código de modalidade do PNCP, ou nulo quando não há equivalente. */
  modalidade: number | null;
  objeto: string;
  dataPublicacao: Date | null;
  /** Sessão ou abertura; vale também como prazo, porque a fonte não separa os dois. */
  dataAbertura: Date | null;
  bruto: unknown;
}

/** Fonte que lista licitações já estruturadas (API), em vez de edições de diário em PDF. */
export interface ColetorEstruturado {
  formato: string;
  coletar(fonte: { url: string; codigoOrgao: string }, agora: Date): Promise<{ editais: EditalEstruturado[]; invalidos: number }>;
  /** Endereço da página do edital no portal da fonte. */
  linkPortal(fonte: { url: string }): string;
}

const coletores = new Map<string, ColetorEstruturado>();

export function registrarColetor(c: ColetorEstruturado) {
  coletores.set(c.formato, c);
}

/** O coletor do formato, ou nulo quando o formato é de diário em PDF (ou desconhecido). */
export const coletorDoFormato = (formato: string | null) => (formato ? (coletores.get(formato) ?? null) : null);
