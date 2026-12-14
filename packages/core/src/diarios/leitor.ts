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
