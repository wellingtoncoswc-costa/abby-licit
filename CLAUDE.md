# CLAUDE.md — Abby Licit

Instruções permanentes para o Claude Code neste repositório. Leia este arquivo inteiro antes de qualquer tarefa.

## O que é o sistema

Abby Licit busca licitações e dispensas de todos os órgãos públicos do Brasil (prefeituras, câmaras, autarquias, estados e órgãos federais), casa cada edital com os CNAEs da empresa, dá uma nota de 0 a 100 com o motivo, resume o edital com IA e avisa no WhatsApp pelo AbbyChat. Nas fases seguintes, guarda os documentos de habilitação e monta a proposta de preço.

É uma ferramenta de uso próprio de uma microempresa de informática de Itabela (BA). O banco já nasce com a entidade `empresa` para permitir várias empresas na fase 4.

O plano completo está em `docs/plano/`. Comece por `docs/plano/00-visao-geral.md`. O andamento fica em `docs/plano/progresso.md`.

## Skills obrigatórias

Em todo o desenvolvimento deste repositório, o Claude Code usa sempre as skills **ponytail** e **context-mode**, do início ao fim de cada tarefa, inclusive nas tarefas pequenas.

- Antes de começar qualquer tarefa, confirme que as duas skills estão disponíveis na sessão e carregue as duas.
- Se alguma delas não estiver instalada ou não carregar, pare e avise o Wellington. Não siga a tarefa sem ela.

## Como trabalhar uma tarefa

1. Leia a tarefa inteira no arquivo da fase (por exemplo `docs/plano/fase-1-mvp.md`, tarefa `T05`) e as tarefas de que ela depende.
2. Faça só o que a tarefa pede. Se encontrar algo fora do escopo que precisa mudar, anote em `docs/plano/progresso.md`, na seção "Pendências encontradas", e siga.
3. Escreva os testes da tarefa junto com o código. Testes não acessam a rede: use `fetch` falso e fixtures em `test/fixtures/` ou no `__fixtures__` do pacote.
4. Antes de dizer que terminou, rode `npm run typecheck`, `npm test` e `npm run lint` na raiz, e confira cada item de "Pronto quando" da tarefa.
5. Marque a tarefa em `docs/plano/progresso.md` com a data e uma linha do que foi feito.
6. Uma tarefa por branch e por pull request. Branch: `tNN-descricao-curta`. Título do PR: `TNN: descrição`.

Se uma tarefa depender de algo que só o Wellington pode fornecer (chave de API, endereço de diário, modelo de WhatsApp aprovado), implemente com configuração por variável de ambiente ou pela tela de configurações, deixe um valor de exemplo em `.env.example` e registre a pendência no PR. Não invente valores reais.

## Stack e comandos

- Node.js 22 ou mais novo, TypeScript estrito, ESM (`"type": "module"`), npm workspaces.
- Backend: Fastify + zod. Filas: BullMQ + Redis. Banco: PostgreSQL 16 com pgvector, acesso por Drizzle ORM, migrações versionadas em `packages/db/migrations`.
- Front: React + Vite + TanStack Query + React Router, Tailwind CSS 4, shadcn/ui (`new-york`) e lucide-react, no visual da família Abby (`docs/design/`).
- IA: `@anthropic-ai/sdk`, saída estruturada validada com zod. Modelos por variável de ambiente (`IA_MODELO_TRIAGEM`, `IA_MODELO_LEITURA`), nunca fixos no código.
- PDF: `pdftotext` e `pdftoppm` (poppler-utils) e `tesseract` com idioma `por`, chamados por processo filho dentro do container. Geração de documentos (fase 3): `docxtemplater`, LibreOffice headless para PDF, `pdf-lib` para juntar arquivos.
- Testes: vitest. Lint: eslint + prettier.

Comandos na raiz:

```bash
npm install
npm run dev          # sobe api, worker e web em modo desenvolvimento
npm run db:migrate   # aplica migrações
npm run db:seed      # empresa de exemplo, municípios, CNAEs de exemplo
npm test
npm run typecheck
npm run lint
docker compose -f docker-compose.dev.yml up -d   # postgres, redis, minio
```

## Regras que não mudam

- **Repositório público:** este repositório está público no GitHub. Nunca grave segredos, chaves, `.env`, dados da empresa, documentos de habilitação, PDFs baixados ou respostas reais da IA no repositório. `dados/` e `.env` ficam no `.gitignore`. Fixtures de teste são fictícias.
- **Nada de robô nos portais:** o sistema não se cadastra em portais de compras, não envia proposta, não dá lances e não assina nada. Isso é feito pela pessoa, no portal. Não implemente automação de navegador para esses portais.
- **Certificado digital:** o sistema nunca guarda nem usa o certificado digital da empresa.
- **Certidões:** a emissão automática de certidões fica fora do sistema. Só links diretos para os sites dos órgãos.
- **IA com citação:** toda informação que a IA tira de um edital guarda a página de onde veio. A interface mostra a página.
- **Custo da IA:** toda chamada de IA passa por `packages/core/src/ia/cliente.ts`, que registra tokens e custo e respeita o teto diário configurado. Nenhum outro módulo chama o SDK direto.
- **PNCP com educação:** pausa entre páginas, nova tentativa com espera crescente em 429 e 5xx, timeout por requisição. Não paralelize páginas da mesma consulta.
- **Valores configuráveis:** pesos do ranking, teto ME/EPP, raio, faixa de valor, limites de alerta e horários vêm da tabela `configuracao`, nunca fixos no código.
- **Nomes:** domínio em português (`edital`, `empresa`, `classificacao`), sem acento em identificadores. Mensagens de interface e de log em português do Brasil.
- **Datas:** guardar em UTC (`timestamptz`); exibir em `America/Bahia`. A API do PNCP recebe datas como `AAAAMMDD`.
- **Dinheiro:** `numeric(14,2)` no banco e `string` ou centavos inteiros no código; nunca `float` para somar valores.

- **Visual Abby:** toda tela segue `docs/design/identidade-visual.md` e `docs/design/telas.md`: mesma logomarca da família (`docs/design/marca/`), wordmark `abby licit`, tema claro por padrão com escuro opcional (chave `abby-tema`), fonte Onest e só tokens nas telas, nunca hex fixo em componente. Não crie logo nem paleta própria.

## Fontes externas

- API de consultas do PNCP, sem login: base `https://pncp.gov.br/api/consulta`. Contratações publicadas: `GET /v1/contratacoes/publicacao` (obrigatórios `dataInicial`, `dataFinal`, `codigoModalidadeContratacao`, `pagina`; `tamanhoPagina` até 50: 100 e 500 dão HTTP 400, conferido em 2026-12-13). Propostas em aberto: `GET /v1/contratacoes/proposta` (obrigatórios `dataFinal`, `codigoModalidadeContratacao`, `pagina`). Modalidades usadas: 4 concorrência eletrônica, 6 pregão eletrônico, 8 dispensa, 12 credenciamento.
- Itens e arquivos de uma contratação (manual de integração do PNCP): `GET /v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/itens` e `GET /v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/arquivos`. Confirme a URL base desses dois no manual de integração antes de usar e registre em `docs/plano/decisoes.md`.
- Querido Diário (fase 2): `https://api.queridodiario.ok.org.br/gazettes`, filtrando por código IBGE. A documentação pede ritmo baixo de requisições.

## Onde está cada coisa

```
apps/api       Fastify: rotas REST, autenticação, webhooks
apps/worker    BullMQ: coleta, triagem, ranking, fichas, diários, alertas
apps/web       React: painel e configurações
packages/core  domínio puro: pncp, filtro, ia, ranking, diarios, alertas
packages/db    schema Drizzle, migrações, seeds
spike/         script de medição de volume e custo (manter funcionando)
docs/plano     plano de implementação e progresso
infra/         Dockerfiles, compose de produção, nginx de exemplo, backup
```
