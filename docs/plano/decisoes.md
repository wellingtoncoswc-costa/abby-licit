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

## URLs confirmadas

Confirmadas em 2026-12-13 contra o PNCP real:

- Consultas: `https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao` e `/proposta`.
- Itens: `GET https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/itens`. Em `/api/consulta` este endpoint responde 403.
- Arquivos: `GET https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/arquivos`; cada arquivo traz `url` de download em `https://pncp.gov.br/pncp-api/v1/orgaos/.../arquivos/{n}` (resposta `application/octet-stream`, sem `content-length`).
- A API manda datas sem fuso (`2026-12-12T00:10:14`); o cliente as lê como horário de Brasília (UTC-3) e grava em UTC.
