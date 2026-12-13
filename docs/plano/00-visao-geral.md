# Plano de implementação do Abby Licit: visão geral

O sistema é construído em quatro fases, e cada fase é uma lista de tarefas numeradas que o Claude Code implementa uma por vez, cada uma num pull request. Este arquivo explica a arquitetura, o modelo de dados, a ordem das tarefas e como usar o plano. As tarefas estão em:

| Arquivo | Fase | Tarefas |
| --- | --- | --- |
| `fase-1-mvp.md` | 1. MVP: busca, ranking, ficha resumida, diários oficiais, alertas no WhatsApp | T01 a T21 |
| `fase-2-preparacao.md` | 2. Preparação: pasta de documentos, ficha completa, Querido Diário, retificações, semelhança | T22 a T30 |
| `fase-3-proposta.md` | 3. Proposta: itens, preço, fornecedores, cotações, documentos gerados, histórico de preços | T31 a T40 |
| `fase-4-produto.md` | 4. Produto (opcional): várias empresas, planos, cobrança | T41 a T47 |

O visual do sistema (logomarca da família Abby, tema, telas e componentes) está em `docs/design/`: `identidade-visual.md`, `logomarca.md`, `telas.md`, a pasta `marca/` e o protótipo `prototipo/editais.html`.

Base do plano: o escopo e o plano do MVP aprovados em dezembro de 2026, e o spike que já está em `spike/`.

## Como usar com o Claude Code

1. Copie `CLAUDE.md` para a raiz do repositório e `docs/plano/` para `docs/plano/`, e faça commit.
2. Antes da T01, rode o spike (`npm run spike`) e cole o resumo em `docs/plano/decisoes.md`, seção "Resultado do spike". Os números decidem o teto de custo da IA e o corte do filtro.
3. Abra o Claude Code na raiz do repositório e peça uma tarefa por vez, por exemplo:

```text
Leia CLAUDE.md e docs/plano/00-visao-geral.md. Implemente a tarefa T01 de docs/plano/fase-1-mvp.md, numa branch nova, seguindo os passos e os testes da tarefa. Ao terminar, rode typecheck, testes e lint, atualize docs/plano/progresso.md e abra o pull request.
```

4. Revise e faça merge do PR antes de pedir a próxima tarefa que depende dela. Tarefas sem dependência entre si (a coluna "Depende de") podem correr em paralelo em sessões separadas.
5. Quando uma tarefa precisar de algo seu (seção "O que o Wellington fornece"), o Claude Code deixa a configuração pronta e anota a pendência no PR.

## Arquitetura

```
                 ┌──────────────┐        ┌────────────────────┐
  PNCP (API) ───►│              │        │                    │
                 │  apps/worker │──────► │ PostgreSQL+pgvector│◄──── apps/api ◄──── apps/web (painel)
  Diários   ───► │  (BullMQ)    │        │ + armazenamento S3 │        │
  oficiais       │              │        └────────────────────┘        │ webhook comandos
                 └──────┬───────┘                                      │
                        │ alertas (HTTP + HMAC)                        │
                        ▼                                              │
                 ┌──────────────┐   WhatsApp (API oficial, modelos)    │
                 │   AbbyChat   │◄─────────────────────────────────────┘
                 └──────────────┘
```

Fluxo de um edital do PNCP:

1. `coleta-publicadas` (de hora em hora) e `coleta-propostas` (dispensas, várias vezes ao dia) gravam ou atualizam `edital` pela chave do PNCP.
2. `triagem` roda o filtro por termos (barato, sem IA). O que passa entra na fila `classificacao`.
3. `classificacao` busca os itens quando o objeto é genérico, chama a IA pelo cliente central e grava `classificacao`.
4. `ranking` calcula a nota por empresa e grava `ranking`, ou manda para descartados com o motivo.
5. `ficha` roda para quem passa do corte: baixa edital e termo de referência, extrai texto, OCR se for imagem, IA preenche a ficha com páginas.
6. `alertas` monta o resumo diário e os alertas imediatos e chama o AbbyChat.

Diários oficiais entram no passo 1 por outro caminho (leitor do formato do diário, recorte dos atos, extração do aviso pela IA) e seguem do passo 2 em diante igual.

### Processos e implantação

| Processo | O que roda | Escala |
| --- | --- | --- |
| `api` | Fastify, sessão de login, rotas do painel, webhook do AbbyChat | 1 instância |
| `worker` | Filas BullMQ e jobs agendados | 1 instância; concorrência por fila configurável |
| `web` | Build estático do React, servido pelo Nginx | — |
| `postgres` | PostgreSQL 16 + pgvector | container próprio do Abby Licit |
| `redis` | filas | container próprio |
| armazenamento | MinIO no desenvolvimento; em produção, MinIO local ou Cloudflare R2 | — |

Produção roda no mesmo servidor do AbbyChat, num projeto Docker Compose separado (`infra/docker-compose.prod.yml`), atrás do Nginx que já existe, num subdomínio próprio com HTTPS. O Abby Licit não usa o banco do AbbyChat.

### Pacotes

| Pacote | Conteúdo | Regra |
| --- | --- | --- |
| `packages/core` | Domínio puro: cliente PNCP, normalização de texto, filtro, prompts e cliente de IA, ranking, leitores de diário, montagem de alertas | Sem acesso direto ao banco; recebe e devolve objetos. Fácil de testar |
| `packages/db` | Schema Drizzle, migrações, repositórios (funções de leitura e escrita), seeds | Única camada que fala SQL |
| `apps/worker` | Jobs que ligam `core` e `db` | Cada job é idempotente: rodar duas vezes não duplica nada |
| `apps/api` | Rotas HTTP | Valida entrada com zod; nunca chama a IA de forma síncrona numa requisição, exceto ações pedidas pelo usuário |
| `apps/web` | Telas | Fala só com a `api` |

## Modelo de dados

Tudo que é da empresa leva `empresa_id`. Tudo que vem de fora (editais, itens, arquivos, diários) é compartilhado. Colunas `criado_em` e `atualizado_em` (`timestamptz`) em todas as tabelas, omitidas abaixo.

### Fase 1

| Tabela | Colunas principais | Índices e restrições |
| --- | --- | --- |
| `usuario` | id, email, nome, senha_hash (argon2), ativo | único(email) |
| `empresa` | id, cnpj (nulo antes de abrir), razao_social, nome_fantasia, porte (`ME`, `EPP`, `MEI`), municipio_base_ibge, raio_km, valor_min, valor_max, contratos_simultaneos, atende_fora | |
| `usuario_empresa` | usuario_id, empresa_id, papel (`dono`, `membro`) | único(usuario_id, empresa_id) |
| `empresa_cnae` | id, empresa_id, codigo, descricao, principal, tipo (`servico_presencial`, `servico_remoto`, `equipamento`), exige_compra | único(empresa_id, codigo) |
| `cnae_termo` | id, empresa_cnae_id, termo (normalizado), tipo (`incluir`, `excluir`), origem (`manual`, `feedback`, `seed`), ativo | único(empresa_cnae_id, termo, tipo) |
| `configuracao` | empresa_id (PK), pesos (jsonb), corte_ficha, limite_alerta_imediato, hora_resumo, whatsapp_destino, modalidades (int[]), esferas (text[]), tipos_orgao (text[]), teto_me_epp, teto_custo_ia_dia, intervalo_dispensas_min | |
| `municipio` | codigo_ibge (PK), nome, uf, latitude, longitude, populacao | índice(uf) |
| `fonte_diario` | id, empresa_id, municipio_ibge, url, formato, ativo, ultima_edicao_em, ultima_leitura_em, falhas_seguidas | |
| `orgao` | id, cnpj, razao_social, esfera (`F`, `E`, `M`, `D`), poder, tipo (`prefeitura`, `camara`, `autarquia`, `estado`, `federal`, `outro`), municipio_ibge, uf | único(cnpj) |
| `edital` | id, fonte (`pncp`, `diario`), chave_fonte, orgao_id, numero_processo, modalidade, objeto, informacao_complementar, valor_estimado, sigiloso, srp, data_publicacao, data_abertura, data_encerramento, situacao, link_portal, municipio_ibge, uf, hash_conteudo, vinculado_a (edital_id), bruto (jsonb) | único(fonte, chave_fonte); índices(data_encerramento), (modalidade), (uf, municipio_ibge); GIN de texto em objeto |
| `edital_item` | id, edital_id, numero, material_servico (`M`, `S`), descricao, quantidade, unidade, valor_unitario_estimado, catalogo_codigo, beneficio_me_epp | único(edital_id, numero) |
| `edital_arquivo` | id, edital_id, tipo, titulo, url_origem, chave_armazenamento, tamanho, paginas, texto_extraido, usou_ocr, baixado_em | |
| `diario_edicao` | id, fonte_diario_id, data, numero, url, chave_armazenamento, texto_extraido, processada_em | único(fonte_diario_id, url) |
| `triagem` | edital_id, empresa_id, passou, cnaes_por_termo (text[]), motivo_descarte | PK(edital_id, empresa_id) |
| `classificacao` | id, edital_id, empresa_id, hash_entrada, cnaes (jsonb: código e encaixe), tipo, lote_misto, motivo, modelo, chamada_ia_id | único(edital_id, empresa_id, hash_entrada) |
| `ranking` | edital_id, empresa_id, nota, criterios (jsonb: nota e motivo por critério), eliminado, motivo_eliminacao, calculado_em | PK(edital_id, empresa_id); índice(empresa_id, nota desc) |
| `ficha` | id, edital_id, nivel (`resumida`, `completa`), dados (jsonb com página por campo), modelo, chamada_ia_id | único(edital_id, nivel) |
| `feedback` | id, edital_id, empresa_id, usuario_id, valor (`serve`, `nao_serve`, `descartado`), observacao | |
| `sugestao_termo` | id, empresa_cnae_id, termo, tipo, evidencias (int), situacao (`pendente`, `aceita`, `recusada`) | |
| `alerta` | id, empresa_id, tipo (`resumo`, `imediato`, `dispensa`, `prazo`, `sistema`), editais (int[]), modelo_whatsapp, payload (jsonb), situacao (`pendente`, `enviado`, `falhou`), erro, enviado_em | |
| `chamada_ia` | id, empresa_id, finalidade (`classificacao`, `ficha`, `diario`, `documento`, `cotacao`, `proposta`), modelo, tokens_entrada, tokens_saida, tokens_cache, custo_usd, duracao_ms, sucesso, erro | índice(criado_em) |
| `execucao_coleta` | id, fonte, tipo_job, parametros (jsonb), paginas, novos, atualizados, falhas (jsonb), duracao_ms, sucesso | |

### Fases seguintes (criadas nas tarefas de cada fase)

- Fase 2: `documento` (pasta de habilitação), `documento_exigido` (por edital), `edital_versao` (retificações), `edital_embedding` (vetor).
- Fase 3: `fornecedor`, `cotacao`, `cotacao_item`, `proposta`, `proposta_item`, `preco_homologado`, `modelo_documento`.
- Fase 4: `plano`, `assinatura`, `fatura`, `convite`, políticas de acesso por empresa.

## Ordem das tarefas da fase 1

| Bloco | Tarefas | Depende de |
| --- | --- | --- |
| A. Fundação | T01 monorepo, T02 banco, T03 API e login, T04 web e configurações, T05 seeds de municípios e CNAEs | T01 → T02 → (T03, T05) → T04 |
| B. Coleta | T06 cliente PNCP, T07 jobs de coleta, T08 órgãos e região | T02, T06 → T07; T05 → T08 |
| C. Decisão | T09 filtro, T10 cliente de IA e custo, T11 classificação, T12 ranking, T13 ficha resumida | T07 → T09; T10 → T11; T09, T11 → T12; T12 → T13 |
| D. Diários | T14 estrutura de leitores, T15 levantamento e leitor de Itabela, T16 leitores das cidades próximas | T09 → T14 → T15 → T16 |
| E. Saídas | T17 alertas no Abby Licit, T18 lado AbbyChat, T19 painel, T20 feedback | T12 → T17; T17 ↔ T18; T12, T13 → T19 → T20 |
| F. Produção | T21 implantação, backup e monitoramento | T07 em diante; termina o MVP |

O bloco D pode correr em paralelo com o bloco E depois da T12.

## Decisões já tomadas

- TypeScript em todo o Abby Licit, como o spike. O AbbyChat é Python com FastAPI; a integração entre os dois é por HTTP, e a T18 é a única tarefa no repositório do AbbyChat.
- Modelo menor para triagem e extração de avisos; modelo maior para ficha e, na fase 3, proposta. Os nomes dos modelos vêm do ambiente.
- Coleta de publicadas pode usar a Message Batches API da Anthropic para a triagem que não é urgente, porque custa menos; dispensas sempre em chamada direta, porque o prazo é curto. A T11 implementa os dois caminhos atrás de uma configuração.
- Prompt caching no prompt de sistema da triagem (lista de CNAEs e regras), que se repete em toda chamada.

## Decisões em aberto

Registre cada decisão em `docs/plano/decisoes.md` com data e motivo.

| Decisão | Quando decidir | Opções |
| --- | --- | --- |
| Teto de custo diário da IA | Depois do spike, antes da T11 | Valor em dólares por dia |
| Fonte da tabela de coordenadas dos municípios | T05 | Arquivo público com código IBGE, latitude e longitude; registrar a fonte e a licença |
| Armazenamento em produção | T21 | MinIO no próprio servidor ou Cloudflare R2 |
| Embeddings para a busca por semelhança | T29 (fase 2) | A API do Claude não gera embeddings: usar um provedor de embeddings (por exemplo Voyage AI, com chave) ou um modelo multilíngue local na CPU |
| Gateway de cobrança | T44 (fase 4) | A escolher, com Pix e boleto |

## O que o Wellington fornece

| Item | Para qual tarefa |
| --- | --- |
| Resultado do spike rodado com a chave da API do Claude | T10, T11 |
| CNAEs definitivos (confirmados com o contador) e primeiros termos | T05 (exemplo), T09 (definitivo) |
| Raio em km e lista de cidades próximas | T08, T15, T16 |
| Endereço do diário oficial de cada cidade, se já souber | T15, T16 |
| Chave da API do Claude com limite de gasto mensal | T10 |
| Modelos de mensagem aprovados pela Meta no número do AbbyChat (resumo diário, alerta imediato, dispensa nova, aviso do sistema) | T17, T18 |
| Segredo compartilhado entre Abby Licit e AbbyChat, gerado na implantação | T17, T18 |
| Subdomínio com HTTPS no servidor do AbbyChat | T21 |
| Uso diário com "serve" e "não serve" por duas semanas | Critério de saída do MVP |

## Arquivos de acompanhamento

Crie na T01:

- `docs/plano/progresso.md`: uma linha por tarefa, `- [ ] T01 Monorepo e ferramentas`, marcada com data quando o PR entrar; mais a seção "Pendências encontradas".
- `docs/plano/decisoes.md`: seções "Resultado do spike", "Decisões" (data, decisão, motivo) e "URLs confirmadas".

## Riscos que o código precisa tratar

| Risco | Onde é tratado |
| --- | --- |
| PNCP fora do ar ou lento | T06: novas tentativas, timeout; T07: janela sobreposta; T21: alerta de coleta parada |
| Campo da API ausente ou com outro formato | T06: schemas zod tolerantes, campos desconhecidos guardados em `bruto` |
| Dispensa de prazo curto perdida | T07: job de propostas em aberto com intervalo configurável; T17: alerta imediato |
| Custo da IA fora do teto | T10: teto diário com fila para o dia seguinte; cache por hash |
| Diário muda de layout | T14: contador de falhas e alerta de sistema; testes com edições salvas |
| PDF escaneado | T13 e T15: OCR com tesseract |
| Valor sigiloso (zero na API) | T12: critério de valor neutro e aviso |
| Mesma licitação no diário e no PNCP | T14: vínculo por órgão, número do processo e data |
| Repositório público | `CLAUDE.md`: nada de segredo ou dado real no repositório. Antes da fase 2, que guarda documentos da empresa, vale tornar o repositório privado |
