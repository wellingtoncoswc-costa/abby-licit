import { ExternalLink, FileText, MapPin } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Carregando, ErroCard } from "@/componentes/estados";
import { BotoesFeedback, CitacaoPagina, DispensaChip, dataCurta, dataHora, FonteChip, MotivoRanking, PrazoChip, TipoChip, Valor, VisualizadorPdf } from "@/componentes/edital";
import { NotaSelo } from "@/componentes/NotaSelo";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/outros";
import { reais } from "@/lib/formato";
import { useEdital, useFeedback, type Citacao, type DadosFicha, type DetalheEdital } from "@/lib/editais";

const MODALIDADES: Record<number, string> = { 4: "Concorrência eletrônica", 6: "Pregão eletrônico", 8: "Dispensa", 12: "Credenciamento" };
const MAX_ITENS = 10;

const Secao = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <Card>
    <h2 className="mb-3 text-base font-semibold">{titulo}</h2>
    {children}
  </Card>
);

const Campo = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-xs font-medium text-muted-foreground">{rotulo}</dt>
    <dd className="mt-0.5 text-sm">{children}</dd>
  </div>
);

type Abrir = (c: { arquivo: number; pagina: number }) => void;

/** Campo da IA: valor com a página de onde veio, ou "não encontrado no edital". */
function CampoFicha({ rotulo, campo, abrir }: { rotulo: string; campo: Citacao | null; abrir: Abrir }) {
  return (
    <Campo rotulo={rotulo}>
      {campo ? (
        <span>
          {campo.valor} <CitacaoPagina pagina={campo.pagina} onAbrir={() => abrir(campo)} />
        </span>
      ) : (
        <span className="text-muted-foreground">não encontrado no edital</span>
      )}
    </Campo>
  );
}

function Lista({ rotulo, itens, abrir }: { rotulo: string; itens: Citacao[]; abrir: Abrir }) {
  return (
    <Campo rotulo={rotulo}>
      {itens.length === 0 ? (
        <span className="text-muted-foreground">não encontrado no edital</span>
      ) : (
        <ul className="list-disc space-y-1 pl-4">
          {itens.map((c, i) => (
            <li key={i}>
              {c.valor} <CitacaoPagina pagina={c.pagina} onAbrir={() => abrir(c)} />
            </li>
          ))}
        </ul>
      )}
    </Campo>
  );
}

function Ficha({ d, abrir }: { d: DadosFicha; abrir: Abrir }) {
  const v = d.exigencias.visita_tecnica;
  return (
    <div className="space-y-4">
      {d.leitura_parcial && <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">Leitura parcial: o edital é grande e só as páginas mais úteis foram lidas.</p>}
      <dl className="grid gap-4 sm:grid-cols-2">
        <CampoFicha rotulo="Objeto" campo={d.objeto} abrir={abrir} />
        <CampoFicha rotulo="Portal" campo={d.portal} abrir={abrir} />
        <CampoFicha rotulo="Critério de julgamento" campo={d.criterio_julgamento} abrir={abrir} />
        <CampoFicha rotulo="Regime" campo={d.regime} abrir={abrir} />
        <CampoFicha rotulo="Abertura" campo={d.datas.abertura} abrir={abrir} />
        <CampoFicha rotulo="Encerramento" campo={d.datas.encerramento} abrir={abrir} />
        <CampoFicha rotulo="Sessão" campo={d.datas.sessao} abrir={abrir} />
        <CampoFicha rotulo="Impugnação" campo={d.datas.impugnacao} abrir={abrir} />
        <CampoFicha rotulo="Esclarecimentos" campo={d.datas.esclarecimentos} abrir={abrir} />
        <CampoFicha rotulo="Amostra" campo={d.exigencias.amostra} abrir={abrir} />
        <CampoFicha rotulo={v ? `Visita técnica (${v.obrigatoria ? "obrigatória" : "facultativa"})` : "Visita técnica"} campo={v} abrir={abrir} />
      </dl>
      <dl className="grid gap-4">
        <Lista rotulo="Itens ou lotes de interesse" itens={d.itens_interesse} abrir={abrir} />
        <Lista rotulo="Atestados exigidos" itens={d.exigencias.atestados} abrir={abrir} />
        <Lista rotulo="Riscos" itens={d.riscos} abrir={abrir} />
      </dl>
    </div>
  );
}

function Itens({ itens }: { itens: DetalheEdital["itens"] }) {
  const [todos, setTodos] = useState(false);
  const vistos = todos ? itens : itens.slice(0, MAX_ITENS);
  if (itens.length === 0) return <p className="text-sm text-muted-foreground">Os itens deste edital não foram coletados.</p>;
  return (
    <>
      <ul className="divide-y">
        {vistos.map((i) => (
          <li key={i.id} className="flex justify-between gap-3 py-2 text-sm">
            <span className="min-w-0"><span className="tabular-nums text-muted-foreground">{i.numero}.</span> {i.descricao}</span>
            <span className="shrink-0 text-right tabular-nums text-muted-foreground">
              {i.quantidade ? `${Number(i.quantidade)} ${i.unidade ?? ""}` : ""}
              {i.valorUnitarioEstimado ? ` · ${reais(i.valorUnitarioEstimado)}` : ""}
            </span>
          </li>
        ))}
      </ul>
      {itens.length > MAX_ITENS && !todos && <Button variant="ghost" className="mt-2" onClick={() => setTodos(true)}>Ver todos os {itens.length}</Button>}
    </>
  );
}

export default function Edital() {
  const id = Number(useParams().id);
  const q = useEdital(id);
  const feedback = useFeedback();
  const [pdf, setPdf] = useState<{ arquivo: number; titulo: string; pagina: number } | null>(null);
  if (q.isPending) return <Carregando linhas={4} />;
  if (q.isError || !q.data) return <ErroCard onRepetir={() => q.refetch()} />;
  const d = q.data;
  const e = d.edital;
  const abrirArquivo = (indice: number, pagina: number) => {
    const a = d.arquivos[indice];
    if (a?.guardado) setPdf({ arquivo: a.id, titulo: a.titulo ?? "Arquivo", pagina });
  };
  // A citação diz "arquivo N" na ordem em que a ficha leu os arquivos, a mesma ordem do cadastro.
  const abrir: Abrir = (c) => abrirArquivo(c.arquivo - 1, c.pagina);
  return (
    <div className="space-y-6">
      <Link to="/" className="text-sm text-primary hover:underline">← Editais</Link>
      <div className="flex gap-4">
        <NotaSelo nota={Math.round(d.ranking.nota)} corteResumo={d.config.corteFicha} corteImediato={d.config.limiteAlertaImediato} className="size-14 shrink-0 text-lg" />
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">{e.objeto}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {e.orgao ?? "órgão não informado"}
            {e.numeroProcesso && <> · <span className="font-mono">{e.numeroProcesso}</span></>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <FonteChip fonte={e.fonte} />
            {e.dispensa && <DispensaChip />}
            <TipoChip tipo={d.classificacao?.tipo ?? null} />
            {e.linkPortal && (
              <a href={e.linkPortal} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                <ExternalLink className="size-3.5" />
                {e.fonte === "pncp" ? "Abrir no PNCP" : "Abrir no diário"}
              </a>
            )}
          </div>
        </div>
      </div>

      {d.ranking.eliminado && <p className="rounded-md border border-critical/30 px-3 py-2 text-sm">Fora do ranking: {d.ranking.motivoEliminacao}.</p>}

      <Card>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Campo rotulo="Prazo"><PrazoChip data={e.dataEncerramento} /> <span className="text-muted-foreground">{dataHora(e.dataEncerramento)}</span></Campo>
          <Campo rotulo="Valor estimado"><Valor valor={e.valorEstimado} sigiloso={e.sigiloso} /></Campo>
          <Campo rotulo="Modalidade">{e.modalidade ? (MODALIDADES[e.modalidade] ?? e.modalidade) : "—"}</Campo>
          <Campo rotulo="Local"><span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{[e.cidade, e.uf].filter(Boolean).join("/") || "não informado"}</span></Campo>
        </dl>
        <div className="mt-4"><BotoesFeedback grande atual={d.feedback.atual} onMarcar={(valor) => feedback.mutate({ id, valor })} /></div>
      </Card>

      <Secao titulo="Por que apareceu">
        <MotivoRanking motivo={d.classificacao?.motivo ?? null} criterios={d.ranking.criterios} pesos={d.config.pesos} aberto />
        {d.classificacao && d.classificacao.cnaes.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">CNAEs que casaram: {d.classificacao.cnaes.map((c) => `${c.codigo} (${c.encaixe})`).join(", ")}</p>
        )}
      </Secao>

      <Secao titulo="Ficha resumida">
        {d.ficha ? <Ficha d={d.ficha.dados} abrir={abrir} /> : <p className="text-sm text-muted-foreground">A ficha ainda não foi gerada: ela sai para editais acima da nota de corte ({d.config.corteFicha}).</p>}
      </Secao>

      <Secao titulo="Itens"><Itens itens={d.itens} /></Secao>

      <Secao titulo="Arquivos">
        {d.arquivos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum arquivo baixado ainda.</p>
        ) : (
          <ul className="divide-y">
            {d.arquivos.map((a, i) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate"><FileText className="mr-1 inline size-4 text-muted-foreground" />{a.titulo ?? "Arquivo"}{a.paginas ? ` · ${a.paginas} p.` : ""}</span>
                <Button variant="outline" size="sm" disabled={!a.guardado} onClick={() => abrirArquivo(i, 1)}>Abrir</Button>
              </li>
            ))}
          </ul>
        )}
      </Secao>

      <Secao titulo="Histórico">
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>Chegou em {dataCurta(d.ranking.chegouEm)}.</li>
          {d.feedback.historico.map((h, i) => (
            <li key={i}>{dataCurta(h.criadoEm)}: marcado como {h.valor === "nao_serve" ? "não serve" : h.valor === "serve" ? "serve" : "descartado"}.</li>
          ))}
        </ul>
      </Secao>

      {pdf && <VisualizadorPdf arquivoId={pdf.arquivo} titulo={pdf.titulo} pagina={pdf.pagina} onFechar={() => setPdf(null)} />}
    </div>
  );
}
