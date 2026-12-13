# Telas do Abby Licit

Este arquivo descreve cada tela, os componentes próprios do produto e os estados que toda tela tem. Cores, fontes, marca e tokens estão em `docs/design/identidade-visual.md`; aqui só se usa o que está lá. A tela Editais tem um protótipo estático em `docs/design/prototipo/editais.html`.

## Princípios

- **A decisão vem primeiro.** Em cada edital, a primeira coisa que se lê é a nota, o motivo em uma linha e o prazo. Valor, órgão e cidade vêm logo abaixo. O resto fica na tela do edital.
- **Toda informação da IA mostra a página.** Campo vindo da leitura do edital tem um link `p. 12` que abre o PDF naquela página. Campo sem página não aparece como fato: aparece como "não encontrado no edital".
- **Celular de primeira classe.** O painel é aberto no celular. Toda tela funciona em 360 px de largura, com alvos de toque de pelo menos 44 px.
- **Calma.** Fundo Névoa, cartões brancos, uma cor de destaque por tela. Nada pisca, nada fica vermelho sem pedir ação.

## Grade e espaçamento

| Item | Valor |
|---|---|
| Largura máxima do conteúdo | 1200 px (`max-w-6xl`), centralizado, à direita do trilho |
| Margem lateral | 16 px no celular, 24 px no tablet, 32 px no desktop |
| Espaço entre cartões | 12 px (`gap-3`) na lista, 24 px (`gap-6`) entre seções |
| Pontos de quebra | `sm` 640, `md` 768, `lg` 1024 (trilho lateral aparece), `xl` 1280 |
| Título da página | 24 px peso 600 (`text-2xl font-semibold tracking-tight`) |
| Texto | 14 px no desktop e 15 px no celular, peso 400; rótulos 12 px peso 500 em `text-muted-foreground` |

## Estados que toda tela tem

| Estado | Como aparece |
|---|---|
| Carregando | `Skeleton` do shadcn no formato do conteúdo (cartões cinza). Nada de spinner de tela cheia |
| Vazio | Marca de 48 px em 40% de opacidade, uma frase do que falta e um botão para resolver. Ex.: "Nenhum edital acima do corte hoje." + "Ver todos" |
| Erro | Cartão com borda `critical/30`, frase simples e botão "Tentar de novo". Detalhe técnico só na tela Saúde |
| Sem conexão | Faixa fina no topo em `warning` dizendo que os dados podem estar desatualizados |
| Ação feita | `Sonner` (toast) no canto inferior, 4 s, com "Desfazer" quando der (descartar, marcar) |

## Componentes do produto

Montados sobre o shadcn/ui, em `apps/web/src/componentes/`.

| Componente | O que mostra | Detalhes |
|---|---|---|
| `NotaSelo` | Nota de 0 a 100 do ranking | Círculo de 40 px com o número em `tabular-nums`, peso 600. Cor pela regra de faixas da identidade visual. Tooltip com a nota de cada critério |
| `PrazoChip` | Tempo até a abertura | Ícone `CalendarClock` + "em 4 dias úteis" ou "hoje 14:00". Cor pela regra de prazo |
| `TipoChip` | Serviço, equipamento ou os dois | `Badge` variante `outline` com `Wrench` ou `Package` |
| `FonteChip` | PNCP ou diário oficial | Ícone `Landmark` ou `Newspaper` + nome curto da fonte, em `text-muted-foreground` |
| `DispensaChip` | Contratação direta | `Badge` `outline` com `Zap` e o texto "dispensa" |
| `Valor` | Valor estimado | `R$ 12.345,67` em `tabular-nums`; "valor sigiloso" em itálico quando o órgão não informa |
| `CitacaoPagina` | Origem de um campo da IA | Link `p. 12` com `FileText` 14 px, em `text-primary`, abre o `VisualizadorPdf` naquela página |
| `MotivoRanking` | Por que o edital ficou nessa posição | Uma linha (o motivo da classificação) e, ao abrir, as barras dos seis critérios com peso e nota |
| `PontoNovo` | Edital que chegou desde a última visita | Ponto de 8 px em `bg-accent` antes do título; some quando o edital é aberto |
| `BotoesFeedback` | Serve, não serve, descartar | Três botões `ghost` com ícone; o marcado fica `secondary`. No celular, deslizar o cartão para a direita marca "serve" e para a esquerda descarta |
| `VisualizadorPdf` | PDF do edital | `Sheet` lateral no desktop (60% da largura) e tela cheia no celular, com pdf.js, número da página e busca no texto |

## Telas da fase 1

### Entrar (`/entrar`)

Cartão de login da família (identidade visual). Campos e-mail e senha, botão "Entrar" em `primary` de largura total, mensagem de erro abaixo do botão. Sem "criar conta" na fase 1.

### Editais (`/` e `/editais`)

A tela principal. Protótipo em `prototipo/editais.html`.

- **Cabeçalho:** título "Editais", data de hoje e a contagem ("18 acima do corte, 3 novos"). À direita, busca por texto e o botão "Filtros".
- **Abas:** Ativos, Marcados, Descartados (`Tabs` do shadcn).
- **Filtros** (em `Popover` no desktop e `Drawer` no celular): tipo, UF, modalidade, faixa de valor, só dispensas, fonte. Filtros ativos viram etiquetas removíveis acima da lista.
- **Lista:** um cartão por edital, ordenado pela nota. Conteúdo do cartão, de cima para baixo:
  1. `NotaSelo` à esquerda; à direita, `PontoNovo` + objeto em até duas linhas (15 px peso 500).
  2. `MotivoRanking` em uma linha, `text-muted-foreground`.
  3. Linha de chips: `PrazoChip`, `TipoChip`, `DispensaChip` quando houver, `Valor`.
  4. Órgão, cidade/UF e distância da cidade base (`MapPin`), e `FonteChip`, em 12 px.
  5. `BotoesFeedback` alinhados à direita (no celular, só por deslize e no menu de três pontos).
- **Desktop largo (a partir de 1280 px):** lista à esquerda (420 px) e o edital selecionado à direita, sem trocar de página.
- **Descartados:** mesmo cartão, com o motivo do descarte no lugar do motivo do ranking e o botão "Trazer de volta".

### Edital (`/editais/:id`)

- **Topo:** `NotaSelo` grande (56 px), objeto completo, órgão, número da compra em `font-mono`, `FonteChip` e o link "Abrir no PNCP" ou "Abrir no diário".
- **Faixa de decisão:** prazo, valor, modalidade, local de execução e distância, em `fields` de duas colunas no celular e quatro no desktop. `BotoesFeedback` em botões grandes.
- **Seções** (cartões empilhados, nesta ordem):
  1. **Por que apareceu:** `MotivoRanking` aberto, com as barras dos critérios, e os CNAEs e termos que casaram.
  2. **Ficha resumida:** cada campo com valor e `CitacaoPagina`. Campo não encontrado aparece como "não encontrado no edital" em `text-muted-foreground`. Leitura parcial mostra um aviso em `warning` no topo do cartão.
  3. **Itens:** tabela com número, descrição, quantidade, unidade e valor estimado. No celular vira lista. Mais de 10 itens: mostra 10 e "ver todos".
  4. **Arquivos:** lista com nome, tipo e tamanho; abrir leva ao `VisualizadorPdf`.
  5. **Histórico:** quando chegou, mudanças (fase 2) e seu feedback.

### Configurações (`/configuracoes`)

Abas verticais no desktop e lista de seções no celular (cada uma abre sua página): Empresa, CNAEs, Região, Órgãos e modalidades, Diários, Ranking, Alertas, Custo, Aparência.

- **CNAEs:** um cartão por CNAE com código em `font-mono`, descrição e tipo. Termos de incluir em etiquetas `secondary` e de excluir em etiquetas `outline` com borda `critical/40`; campo para adicionar etiqueta com Enter. Sugestões de termos (T20) aparecem no topo do cartão com "Aceitar" e "Recusar".
- **Região:** busca do município base, controle deslizante do raio em km e a contagem "23 municípios no raio". Mapa estático opcional.
- **Ranking:** seis controles deslizantes com o peso em `tabular-nums`, a soma sempre visível, e à direita um cartão de edital fictício com a nota recalculada ao vivo.
- **Alertas:** horário do resumo, corte do alerta imediato e do resumo (com os mesmos selos da lista para mostrar o efeito), número de destino.
- **Custo:** teto diário de IA e o gasto de hoje e do mês, com barra que muda para `warning` em 80% e `critical` em 100%.
- **Aparência:** alternância claro/escuro com `useTema()`.

Salvar: botão "Salvar" fixo no rodapé da aba quando há mudança, e toast ao salvar.

### Saúde (`/saude`)

- Quatro números no topo (`columns`): última coleta do PNCP, leitores de diário com falha, custo de IA hoje, alertas enviados hoje.
- Tabela das últimas execuções de coleta com situação (ícone e texto), duração e quantos editais vieram.
- Leitores de diário: um por linha com cidade, última edição lida e falhas seguidas.
- Gráfico de barras do custo de IA por dia nos últimos 30 dias, em `chart-1`.
- Alertas do sistema em lista, o mais novo primeiro.

## Telas da fase 2

### Pasta (`/pasta`)

- Cabeçalho com a contagem por situação ("12 válidos, 2 vencem em 15 dias, 1 vencido").
- Grupos em `Accordion`: Jurídica, Fiscal, Econômica, Técnica, Declarações. Cada documento é uma linha com tipo, validade, selo de situação e ações (ver, substituir, link de emissão `ExternalLink`).
- Área de arrastar arquivos no topo; depois do envio, a linha aparece como "aguardando sua confirmação" até você conferir.
- **Confirmação:** `Dialog` largo com o PDF à esquerda e os campos sugeridos pela IA à direita, cada um com `CitacaoPagina`, e o botão "Confirmar".

### Checklist do edital

Nova seção na tela do edital, logo após "Por que apareceu": uma linha por exigência com a página do edital, o documento da pasta que atende e o selo (tem, vence antes, falta). O total aparece também como chip no cartão da lista ("falta 2").

### Ficha completa

Substitui a ficha resumida quando lida, com as seções do escopo (habilitação, exigências técnicas, execução, pagamento e penalidades, riscos). Riscos ficam num cartão próprio com borda `warning/40`, um por linha, cada um com página.

## Telas da fase 3

### Proposta (`/propostas/:id`)

- Planilha de itens em tabela densa (linhas de 40 px): disputar (caixa), item, descrição, quantidade, custo, margem, preço final, marca/modelo. Totais por lote e geral fixos no rodapé.
- Células com aviso ganham fundo `warning/10` ou `critical/10` e um tooltip com o motivo (acima da referência, abaixo do piso).
- Painel lateral do item: cotações recebidas, parcelas do preço (custo, frete, imposto, garantia, margem) em lista com valores alinhados, e a faixa de preços homologados (fase 3, T39).
- No celular, a tabela vira lista de itens e cada item abre o painel em tela cheia.

### Pacote

Lista ordenada dos arquivos (arrastar para reordenar), checklist final com o que falta, e os botões "Baixar PDF único" e "Baixar ZIP". A tela "valores para o portal" mostra item e preço com botão de copiar por linha, em `tabular-nums` grande para ler rápido durante a sessão.

## Acessibilidade

- Contraste AA em texto: `muted-foreground` só em texto de apoio, nunca em informação única.
- Cor nunca é o único sinal: prazo, situação e avisos sempre têm ícone ou texto junto.
- Foco visível com `ring` (Vidro no claro, Luz no escuro).
- `prefers-reduced-motion` desliga as transições do trilho e dos cartões.
