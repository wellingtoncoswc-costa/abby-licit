# Decisões

## Resultado do spike

Pendente: rodar `npm run spike` com a chave da API do Claude e colar o resumo aqui.

## Decisões

| Data | Decisão | Motivo |
| --- | --- | --- |
| 2026-12-13 | Armazenamento S3 do desenvolvimento: SeaweedFS (`chrislusf/seaweedfs`) no lugar de MinIO | A MinIO deixou de publicar imagens no Docker Hub e no quay.io (pull negado). Qualquer cliente S3 funciona igual. A escolha de produção continua para a T21 |
| 2026-12-13 | Portas do compose de desenvolvimento: Postgres 5442, Redis 6390, S3 9100, só em 127.0.0.1 | A máquina já roda outros projetos nas portas 5432, 6379 e 9000 |
| 2026-12-13 | Pacotes expõem o código-fonte (`exports` aponta para `src/index.ts`), sem referências de projeto do tsc | Não há build nem emissão (`noEmit`); `tsx` e `vitest` leem TypeScript direto. Cada pacote tem seu `typecheck` |
| 2026-12-13 | `configuracao.teto_custo_ia_dia` nasce com padrão provisório de US$ 5,00 e `teto_me_epp` sem padrão | O teto real depende do spike (decisão em aberto); sem padrão de teto a IA ficaria sem limite. Trocar na tela de configurações |
| 2026-12-13 | Índice de busca do `edital.objeto`: GIN de trigramas sobre `imutavel_unaccent(lower(objeto))`, na migração 0001 escrita à mão | `unaccent()` não é IMMUTABLE e não entra em índice; o envoltório resolve. As consultas do painel devem usar essa mesma expressão |
| 2026-12-13 | Coordenadas dos municípios: `kelvins/municipios-brasileiros` (github.com/kelvins/municipios-brasileiros, licença MIT), 5571 municípios com código IBGE, nome, UF, latitude e longitude. A coluna `populacao` ficou vazia | A fonte não traz população e nenhuma regra do plano a usa ainda; preencher com as estimativas do IBGE se algum critério precisar |
| 2026-12-13 | Componentes do painel: estilo shadcn/ui `new-york` escrito à mão em `apps/web/src/componentes/ui/` (Button, Input, Card, Badge, Skeleton), com `radix-ui` instalado para os próximos; slider, checkbox e select nativos com os tokens da marca | A CLI do shadcn precisa de rede e gera muito mais do que as telas usam; os componentes seguem a mesma API e podem ser trocados pelos oficiais quando a T19 precisar de Popover, Sheet ou Tabs |
| 2026-12-13 | O painel chama a API por `/api/...` (proxy do Vite no desenvolvimento; Nginx na T21) | Mesma origem: cookie de sessão sem CORS e sem `secure` fora do HTTPS |
| 2026-12-13 | PWA só com manifest e ícones, sem service worker | Basta para instalar e abrir em tela cheia; cache offline não faz sentido para dados que mudam de hora em hora |
| 2026-12-13 | Node 22 ou mais novo (CI e `engines`), em vez do 20 do plano | O Vitest 5 exige Node 22.12+ e o jsdom 31 exige 22.22+; no Node 20 o teste do painel nem inicia. A máquina de produção já roda Node 22 |
| 2026-12-13 | Domínio de produção: `abbylicit.abbysystems.com.br` (informado pelo Wellington) | Usar na T21 (Nginx e HTTPS) e em `WEB_ORIGEM` de produção |
| 2026-12-13 | `baixarArquivo` só baixa de `pncp.gov.br` (https) | A URL vem de dados de terceiros; sem lista de servidores o worker poderia ser levado a buscar endereços internos |
| 2026-12-13 | A API de consultas do PNCP aceita no máximo 50 registros por página (100 e 500 dão HTTP 400); o padrão do cliente passou de 500 para 50 | Conferido na API real. O spike e o CLAUDE.md diziam 500 |
| 2026-12-13 | Coleta global, não por empresa: modalidades = união das configurações; intervalo de dispensas = o menor | Os editais são compartilhados entre empresas; no MVP há uma só |
| 2026-12-13 | `execucao_coleta.sucesso` é falso só quando nenhuma página foi lida; falhas parciais ficam em `falhas` | É a falha total que deve disparar o alerta de coleta parada (T21) |
| 2026-12-13 | Coluna nova `edital.proposta_aberta_em`: última vez que a consulta de propostas em aberto trouxe o edital | O plano manda "marcar como aberta" mas o modelo não tinha onde. `situacao` não serve: vem do PNCP e entra no hash |
| 2026-12-13 | Propostas de modalidades que não são dispensa rodam a cada 4× o intervalo de dispensas; o worker relê a configuração a cada 10 min | Atende "intervalo maior" do plano sem criar outra configuração |
| 2026-12-13 | Medição da T11 em coleta real (publicadas de 2026-12-11, modalidades 4, 6 e 12; a 8 voltou vazia por HTTP 429 e ficou fora): 1362 editais novos, 1490 triados, 45 passaram (3,0%); 45 classificados com `claude-haiku-5-5` por US$ 0,0126 (US$ 0,00028 por edital), média de 451 tokens de entrada e 449 de saída | Projeção: cerca de 40 classificações por dia útil, perto de US$ 0,01 por dia, bem abaixo do teto de US$ 5. A saída real (449 tokens) é 3,7× a estimada no spike (120); o custo continua pequeno |
| 2026-12-13 | O cache de prompt do bloco de sistema funciona: 42.724 tokens lidos do cache nas 45 chamadas | O prompt com os CNAEs da empresa passa do mínimo para cache |
| 2026-12-14 | Itabela é lida pela API pública do Portal da Transparência da IMAP (`https://api.imap.org.br`, `cod_orgao_org=1686`), formato `imap-transparencia`, e não pelo site do diário | O `robots.txt` de `diario.io.org.br` proíbe robôs; a página de dados abertos do portal da prefeitura oferece a API para consulta sem robôs. Detalhes em `docs/diarios/itabela.md` |
| 2026-12-14 | Alertas pelo bot do Telegram, no lugar do AbbyChat (WhatsApp); T18 cancelada. Comandos por long polling no worker, sem webhook | WhatsApp pede modelos aprovados pela Meta, janela de 24 h e uma tarefa no repositório do AbbyChat; o Telegram só pede um token e um id de chat, e o polling não depende do domínio nem do HTTPS da T21 |
| 2026-12-14 | Fonte em API (`imap-transparencia`) é um coletor próprio (`ColetorEstruturado`), registrado por formato e executado pelo mesmo job `diario`, no lugar de `LeitorDiario`; o código do órgão fica em `fonte_diario.codigo_orgao` | `LeitorDiario` fala de edições e PDF, e a API da IMAP já entrega o edital estruturado (objeto, modalidade, sessão), então não há o que baixar nem recortar. Reusar o job mantém a vigilância por falhas, o vínculo com o PNCP e a agenda de hora em hora; fonte em API não gera alerta de silêncio, porque cidade pequena pode ficar dias sem licitação nova |
| 2026-12-14 | Produção na própria máquina da Vips Fibra (`170.244.16.21`), projeto Compose `abby-licit-prod`, com portas só em 127.0.0.1 (API 18210, painel 18211) atrás do Nginx do servidor; imagens com `tsx` e SeaweedFS interno | A máquina já atende outros sistemas (portas 5432, 6379, 80 e 443 ocupadas), então o Abby Licit usa rede e volumes próprios e não publica nada além do que o Nginx precisa. Rodar o TypeScript direto com `tsx` repete o desenvolvimento e evita uma etapa de build dos pacotes do monorepo |
| 2026-12-14 | Lista de cidades da região (T16) pelas divisões do IBGE: mesorregião Sul Baiano; Noroeste e Litoral Norte Espírito-santense; Jequitinhonha e Vale do Mucuri inteiros; do Vale do Rio Doce, só as microrregiões de Mantena e Aimorés. 196 cidades em `docs/diarios/cidades-regiao.csv` | Pedido do Wellington: sul da BA, norte do ES e leste de MG na divisa com a BA e o ES. Usar regiões do IBGE deixa o critério conferível e fácil de ajustar; o raio da `configuracao` continua mandando no filtro |

## URLs confirmadas

Confirmadas em 2026-12-13 contra o PNCP real:

- Consultas: `https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao` e `/proposta`.
- Itens: `GET https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/itens`. Em `/api/consulta` este endpoint responde 403.
- Arquivos: `GET https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/arquivos`; cada arquivo traz `url` de download em `https://pncp.gov.br/pncp-api/v1/orgaos/.../arquivos/{n}` (resposta `application/octet-stream`, sem `content-length`).
- A API manda datas sem fuso (`2026-12-12T00:10:14`); o cliente as lê como horário de Brasília (UTC-3) e grava em UTC.

Confirmadas em 2026-12-14 contra a API da IMAP (sem login, sem chave):

- `GET https://api.imap.org.br/api/Licitacoes?cod_orgao_org=1686`, `/api/ContratacaoDireta?cod_orgao_org=1686` e `/api/Editais?cod_orgao_org=1686`. Sem paginação e sem filtro de data: cada chamada traz a lista inteira do órgão.
- Especificação em `https://api.imap.org.br/swagger/v1/swagger.json`.
- O download dos arquivos de edital **não** foi confirmado (`des_url_arquivo_mid` vem nulo ou em `ftp://`).
