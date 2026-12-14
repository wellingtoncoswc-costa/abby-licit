# Fase 1: MVP

O MVP entrega a busca diária no PNCP e nos diários oficiais de Itabela e cidades próximas, o casamento por CNAE, o ranking com motivo, a ficha resumida e o resumo diário no WhatsApp. Ele termina quando, por duas semanas seguidas, a maioria dos editais do topo for marcada como relevante.

Cada tarefa tem: objetivo, contexto, passos por arquivo, testes e "pronto quando". Leia `CLAUDE.md` e `00-visao-geral.md` antes.

---

## T01. Monorepo e ferramentas

**Objetivo:** transformar o repositório do spike num monorepo com workspaces, lint, CI e ambiente local com Docker, sem quebrar o spike.

| Contexto | |
| --- | --- |
| Depende de | nada |
| Estado atual | `spike/`, `test/`, `package.json` com tsx, vitest, zod e `@anthropic-ai/sdk` |
| Cria | `apps/api`, `apps/worker`, `apps/web`, `packages/core`, `packages/db`, `infra/` |

**Passos**

1. `package.json` da raiz: `"workspaces": ["apps/*", "packages/*"]`; scripts `dev` (roda os três apps em paralelo, por exemplo com `concurrently`), `test`, `typecheck`, `lint`, `format`, `db:migrate`, `db:seed`, `spike` (mantido).
2. `tsconfig.base.json` com as opções atuais do `tsconfig.json`; cada pacote tem seu `tsconfig.json` que estende a base. Referências de projeto entre `core`, `db` e os apps.
3. Esqueleto de cada pacote com `package.json`, `src/index.ts` e um teste trivial. Nomes: `@abby-licit/core`, `@abby-licit/db`, `@abby-licit/api`, `@abby-licit/worker`, `@abby-licit/web`.
4. `packages/core/src/config.ts`: leitura das variáveis de ambiente com zod (`DATABASE_URL`, `REDIS_URL`, `S3_*`, `ANTHROPIC_API_KEY`, `IA_MODELO_TRIAGEM`, `IA_MODELO_LEITURA`, `ABBYCHAT_URL`, `ABBYCHAT_SEGREDO`, `SESSAO_SEGREDO`, `FUSO=America/Bahia`). Falha cedo com mensagem clara quando falta algo obrigatório.
5. `.env.example` com todas as variáveis e valores de exemplo, nunca reais.
6. `docker-compose.dev.yml`: `pgvector/pgvector:pg16`, `redis:7`, `minio/minio` com bucket `abby-licit` criado na subida.
7. eslint (flat config, typescript-eslint) e prettier; `npm run lint` passa no código atual.
8. `.github/workflows/ci.yml`: Node 20, `npm ci`, typecheck, lint, test.
9. `docs/plano/progresso.md` e `docs/plano/decisoes.md` como descrito em `00-visao-geral.md`.
10. Atualizar o `README.md` com a estrutura nova e os comandos, mantendo a seção do spike.

**Testes:** os testes atuais do spike continuam passando; um teste de `config.ts` com variáveis faltando.

**Pronto quando:** `npm install`, `npm run typecheck`, `npm run lint` e `npm test` passam na raiz; `docker compose -f docker-compose.dev.yml up -d` sobe os três serviços; `npm run spike -- --help` ainda funciona; o CI passa no PR.

---

## T02. Banco de dados e migrações

**Objetivo:** criar o schema da fase 1 em Drizzle, as migrações e os repositórios básicos.

| Contexto | |
| --- | --- |
| Depende de | T01 |
| Tabelas | as da seção "Fase 1" do modelo de dados em `00-visao-geral.md` |

**Passos**

1. `packages/db/src/schema/*.ts`: um arquivo por grupo (`empresa.ts`, `edital.ts`, `ia.ts`, `alerta.ts`, `diario.ts`, `coleta.ts`), com tipos, enums Postgres, chaves e índices da tabela do modelo.
2. Extensões na primeira migração: `vector`, `unaccent`, `pg_trgm`. Índice GIN com trigramas em `edital.objeto` sem acento para a busca do painel.
3. `packages/db/drizzle.config.ts` e scripts `db:generate`, `db:migrate`.
4. `packages/db/src/cliente.ts`: pool com `pg` e instância do Drizzle.
5. `packages/db/src/repos/`: funções usadas nas próximas tarefas, como `upsertEdital`, `upsertItens`, `registrarExecucaoColeta`, `obterConfiguracao`, `salvarClassificacao`, `salvarRanking`. Upsert por `(fonte, chave_fonte)` só atualiza quando `hash_conteudo` muda e devolve se foi novo, atualizado ou igual.
6. Testes de integração contra o Postgres do compose, numa base criada e apagada pelo próprio teste (variável `DATABASE_URL_TESTE`). Marque esses testes para pular quando a variável não existir, para o CI sem banco não quebrar, e adicione um job de CI com serviço Postgres para rodá-los.

**Testes:** upsert de edital novo, igual e alterado; restrição única de `triagem`; cascata ao apagar empresa nas tabelas da empresa, sem apagar editais.

**Pronto quando:** `npm run db:migrate` cria tudo numa base vazia; os testes de integração passam no CI com Postgres.

---

## T03. API base e login

**Objetivo:** servidor Fastify com login de um usuário e as rotas de configuração.

| Contexto | |
| --- | --- |
| Depende de | T02 |
| Usuários | um só no MVP, criado por comando; a tabela já aceita vários |

**Passos**

1. `apps/api/src/servidor.ts`: Fastify com `@fastify/cookie`, `@fastify/helmet`, `@fastify/rate-limit`, CORS só para a origem do painel, log com pino.
2. `apps/api/src/auth/`: login por e-mail e senha (argon2), sessão em cookie `httpOnly`, `secure`, `sameSite=lax`, assinada com `SESSAO_SEGREDO`, guardada no Redis com validade de 30 dias. Limite de tentativas por IP. Rotas `POST /auth/login`, `POST /auth/logout`, `GET /auth/eu`.
3. `apps/api/src/cli/criar-usuario.ts` e script `npm run usuario:criar -- email nome`, que pede a senha no terminal sem exibir.
4. Middleware que resolve a empresa ativa do usuário (`usuario_empresa`) e a coloca no contexto da requisição; toda rota de dados da empresa usa esse `empresa_id`.
5. Rotas de configuração, com schemas zod: `GET/PUT /empresa`, `GET/POST/PUT/DELETE /cnaes`, `GET/POST/DELETE /cnaes/:id/termos`, `GET/PUT /configuracao`, `GET/POST/PUT/DELETE /diarios`.
6. `GET /saude`: banco, Redis e armazenamento respondem.
7. Erros em formato único `{ erro: { codigo, mensagem } }`, mensagens em português.

**Testes:** login certo e errado, limite de tentativas, rota protegida sem sessão, usuário não acessa empresa de outro (crie duas empresas no teste), validação dos pesos do ranking (soma livre, cada peso de 0 a 100).

**Pronto quando:** dá para criar o usuário pelo comando, entrar, ler e alterar a configuração pela API, e o isolamento por empresa tem teste.

---

## T04. Painel base e tela de configurações

**Objetivo:** front React com login e a tela de configurações completa do escopo.

| Contexto | |
| --- | --- |
| Depende de | T03 |
| Campos | CNAEs e termos, porte, cidade base e raio, faixa de valor, órgãos (esferas e tipos), modalidades, diários oficiais, portais, pesos do ranking, alertas (limite, horário do resumo, WhatsApp de destino), teto de custo da IA |

**Passos**

1. `apps/web`: Vite + React + TypeScript, React Router, TanStack Query, um cliente HTTP com cookie. Visual da família Abby conforme `docs/design/identidade-visual.md`: Tailwind CSS 4 com os tokens copiados para `apps/web/src/styles.css`, shadcn/ui estilo `new-york`, lucide-react, fontes Onest e JetBrains Mono, arquivos da marca em `apps/web/public/`, `useTema()` e `TEMA_BOOT`, manifest do PWA.
2. Esqueleto de navegação de `docs/design/telas.md`: trilho lateral com `abby licit` no desktop, barra inferior no celular, tela de login da família e os estados de carregando, vazio e erro.
3. Telas: `/entrar`, `/configuracoes` com abas Empresa, CNAEs, Região, Órgãos e modalidades, Diários, Ranking, Alertas, Custo, Aparência.
4. Aba CNAEs: lista de CNAEs com tipo e, para cada um, termos de incluir e excluir editáveis como etiquetas.
5. Aba Região: município base com busca por nome (da tabela `municipio`, T05) e raio em km; mostra quantos municípios ficam dentro do raio.
6. Aba Ranking: os seis pesos com controle deslizante e a nota de exemplo recalculada ao vivo com um edital fictício.
7. Layout responsivo, porque o painel vai ser aberto no celular.

**Testes:** troca de tema persiste no `localStorage`; testes de componente da aba de CNAEs e da aba de Ranking com vitest e Testing Library.

**Pronto quando:** toda a configuração do escopo pode ser preenchida e salva pela tela, e recarregar a página mostra os valores salvos; as telas seguem o visual Abby nos temas claro e escuro.

---

## T05. Seeds: municípios, empresa e CNAEs de exemplo

**Objetivo:** dados de base para a região e um perfil de exemplo para testar sem o CNPJ.

| Contexto | |
| --- | --- |
| Depende de | T02 |
| Origem dos CNAEs | `spike/termos.ts` (`CNAES_EXEMPLO`) |

**Passos**

1. `packages/db/seeds/municipios.csv`: código IBGE, nome, UF, latitude, longitude, população, de uma fonte pública. Registre a fonte e a licença em `decisoes.md`.
2. `packages/db/src/seeds/municipios.ts`: importa o CSV de forma idempotente.
3. `packages/core/src/regiao.ts`: `municipiosNoRaio(base, raioKm, municipios)` com distância de Haversine.
4. `packages/db/src/seeds/exemplo.ts`: empresa "Empresa de exemplo" com base em Itabela, raio padrão de 150 km, porte ME, os CNAEs e termos de `CNAES_EXEMPLO` (origem `seed`), configuração com os pesos iniciais do escopo: encaixe 30, ME/EPP 20, distância 15, valor 15, prazo 10, documentos 10.
5. Mover `CNAES_EXEMPLO` para `packages/core/src/cnae/exemplo.ts` e fazer o spike importar de lá.

**Testes:** `municipiosNoRaio` com três municípios conhecidos; seed rodado duas vezes não duplica.

**Pronto quando:** `npm run db:seed` deixa a base pronta para a coleta e a tela de configurações mostra a empresa de exemplo.

---

## T06. Cliente PNCP de produção

**Objetivo:** levar o cliente do spike para `packages/core`, com itens, arquivos e validação.

| Contexto | |
| --- | --- |
| Depende de | T01 |
| Origem | `spike/pncp.ts`, `spike/tipos.ts` |
| Endpoints | `/v1/contratacoes/publicacao`, `/v1/contratacoes/proposta`, `/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/itens`, `.../arquivos` |

**Passos**

1. `packages/core/src/pncp/cliente.ts`: a lógica de paginação, pausa, novas tentativas e timeout do spike, mais `listarItens(cnpj, ano, seq)`, `listarArquivos(cnpj, ano, seq)` e `baixarArquivo(url)` em stream.
2. Confirmar no manual de integração a URL base dos endpoints de itens e arquivos e registrar em `decisoes.md`, seção "URLs confirmadas".
3. `packages/core/src/pncp/schemas.ts`: schemas zod tolerantes (campos opcionais e nulos aceitos; `passthrough` para guardar o resto em `bruto`). Um registro inválido é registrado como falha e não derruba a página.
4. `packages/core/src/pncp/mapear.ts`: converte `Contratacao` em `EditalNovo` (o formato de `upsertEdital`) e calcula `hash_conteudo` com os campos que importam (objeto, valores, datas, situação, link).
5. O spike passa a usar este cliente.

**Testes:** os testes de `test/pncp.test.ts` migrados; itens e arquivos com fixtures; registro com campo faltando; 429 seguido de sucesso; hash muda quando a data de encerramento muda e não muda quando só a ordem dos campos muda.

**Pronto quando:** spike e testes usam o mesmo cliente, e itens e arquivos são lidos de fixtures reais anonimizadas.

---

## T07. Jobs de coleta

**Objetivo:** coleta automática de hora em hora e de dispensas abertas várias vezes ao dia.

| Contexto | |
| --- | --- |
| Depende de | T02, T06 |
| Filas | `coleta-publicadas`, `coleta-propostas`, `triagem` |

**Passos**

1. `apps/worker/src/filas.ts`: conexão BullMQ, filas, política de novas tentativas e limpeza de jobs antigos.
2. `apps/worker/src/jobs/coleta-publicadas.ts`: para cada modalidade ativa na configuração, consulta a janela de ontem e hoje (fuso `America/Bahia` convertido para a data da API), grava com `upsertEdital`, grava `execucao_coleta`, enfileira `triagem` para editais novos e alterados. Agendado de hora em hora, com `jobId` fixo por janela para não rodar duas vezes ao mesmo tempo.
3. `apps/worker/src/jobs/coleta-propostas.ts`: modalidade 8 (e as outras ativas, com intervalo maior), `dataFinal` igual a hoje; marca como `aberta` o que vier e enfileira `triagem`. Intervalo vindo de `configuracao.intervalo_dispensas_min`.
4. `apps/worker/src/agenda.ts`: registra os jobs repetidos na subida do worker, lendo intervalos da configuração.
5. Comando manual `npm run coleta -- --de AAAA-MM-DD --ate AAAA-MM-DD` para reprocessar um período.
6. Encerramento limpo do worker (SIGTERM espera o job atual).

**Testes:** job com cliente falso grava novos, ignora iguais e reenfileira alterados; job repetido na mesma janela não duplica; falha de página fica em `execucao_coleta.falhas`.

**Pronto quando:** com o worker rodando por um dia no ambiente local, `execucao_coleta` mostra uma execução por hora sem falha total, e a contagem diária fica na mesma ordem do spike.

---

## T08. Órgãos, esfera e região

**Objetivo:** classificar o órgão de cada edital e saber se o edital está no raio da empresa.

| Contexto | |
| --- | --- |
| Depende de | T05, T07 |

**Passos**

1. `packages/core/src/orgao/classificar.ts`: tipo do órgão a partir de esfera, poder e razão social (`prefeitura`, `camara` para poder legislativo municipal, `autarquia`, `estado`, `federal`, `outro`). Regras simples e testáveis.
2. Upsert de `orgao` dentro de `upsertEdital`.
3. `packages/core/src/regiao.ts`: `editalNaRegiao(edital, empresa)` usando o município do edital e o raio; editais sem município ficam como fora da região, com motivo.
4. Filtro da configuração por esfera e tipo de órgão aplicado na triagem (T09).

**Testes:** câmara municipal vira `camara`; município a 100 km com raio de 150 km está na região.

**Pronto quando:** todo edital coletado tem órgão com tipo e distância calculada até a cidade base.

---

## T09. Filtro por termos

**Objetivo:** o primeiro filtro, sem IA, que descarta a maior parte do volume.

| Contexto | |
| --- | --- |
| Depende de | T07, T08 |
| Origem | lógica de `spike/termos.ts` (normalização, `exigeCompra`, palavras de compra e de serviço) |

**Passos**

1. `packages/core/src/texto/normalizar.ts`: minúsculas, sem acento, espaços únicos, pontuação removida.
2. `packages/core/src/filtro/filtrar.ts`: `filtrar(edital, itens?, perfil)` devolve `{ passou, cnaes, motivo }`. Regras, nesta ordem: modalidade ativa; esfera e tipo de órgão ativos; prazo não encerrado; valor dentro da faixa, ou sigiloso; termos de excluir; termos de incluir por CNAE; para CNAE `servico_presencial`, edital na região; para `equipamento` com `exigeCompra`, objeto com cara de compra.
3. `apps/worker/src/jobs/triagem.ts`: lê o perfil da empresa (cache de 5 minutos), grava `triagem`, enfileira `classificacao` para quem passou.
4. Quando o objeto é genérico (lista de expressões como "material permanente", "aquisição de equipamentos diversos"), busca os itens (T06) e filtra também pela descrição dos itens.

**Testes:** casos de `test/filtro.test.ts` migrados e ampliados com: termo de excluir vence o de incluir; serviço presencial fora do raio sai com motivo; objeto genérico passa pelos itens; sigiloso não é descartado pelo valor.

**Pronto quando:** rodando sobre a coleta de um dia, a taxa de passagem fica próxima da medida no spike e cada descarte tem motivo.

---

## T10. Cliente central de IA e controle de custo

**Objetivo:** um único ponto de chamada à API do Claude, com custo registrado e teto diário.

| Contexto | |
| --- | --- |
| Depende de | T02 |
| Origem | `spike/classificador.ts`, `spike/custo.ts` |

**Passos**

1. `packages/core/src/ia/cliente.ts`: `chamar({ finalidade, modelo, sistema, entrada, schema, empresaId })` usa o SDK com saída estruturada validada por zod, prompt caching no bloco de sistema, timeout e novas tentativas em erro temporário. Devolve o objeto validado e grava `chamada_ia` com tokens e custo.
2. `packages/core/src/ia/precos.ts`: tabela de preços por modelo (de `spike/custo.ts`), com data da tabela; o custo é calculado a partir dos tokens que a API devolve.
3. `packages/core/src/ia/orcamento.ts`: `podeGastar(empresaId, estimativa)` soma o custo do dia (fuso `America/Bahia`) e compara com `teto_custo_ia_dia`. Ao chegar a 80% e a 100%, cria um `alerta` do tipo `sistema`.
4. `packages/core/src/ia/lote.ts`: envio e leitura de lotes pela Message Batches API, para triagem não urgente; os resultados voltam pela mesma validação e registro de custo.
5. Nenhum outro arquivo importa `@anthropic-ai/sdk`. Adicione uma regra de lint que proíbe o import fora de `packages/core/src/ia/`.

**Testes:** cliente com SDK falso grava `chamada_ia`; resposta inválida gera erro tratado; teto atingido bloqueia nova chamada; custo calculado bate com a tabela.

**Pronto quando:** toda chamada de IA do sistema passa por aqui e aparece em `chamada_ia` com custo.

---

## T11. Classificação por CNAE

**Objetivo:** a IA diz quais CNAEs combinam, o grau de encaixe e o motivo.

| Contexto | |
| --- | --- |
| Depende de | T09, T10 |
| Origem | `esquemaClassificacao`, `montarSistema`, `montarEntrada` de `spike/classificador.ts` |

**Passos**

1. `packages/core/src/ia/prompts/classificacao.ts`: prompt do spike, com os CNAEs da empresa (código, descrição e tipo) e a descrição dos itens quando houver.
2. `apps/worker/src/jobs/classificacao.ts`: calcula `hash_entrada` (objeto, itens, CNAEs); se já existe classificação com o mesmo hash, reaproveita. Senão, verifica o orçamento e chama a IA.
3. Caminho urgente (chamada direta) para dispensas e editais com encerramento em até 3 dias úteis; caminho em lote para o resto, quando `usar_lote` estiver ligado na configuração. Um job agendado recolhe os lotes prontos.
4. Quando o teto do dia é atingido, o job é adiado para depois da meia-noite com prioridade pela data de encerramento.
5. Ao terminar, enfileira `ranking`.

**Testes:** reaproveitamento por hash; dispensa vai pelo caminho direto; teto adia; resposta com CNAE que a empresa não tem é rejeitada pelo schema.

**Pronto quando:** você revisa à mão uma amostra de 50 editais classificados e a maioria está certa, e o custo diário fica dentro do teto (registre o resultado em `decisoes.md`).

---

## T12. Ranking

**Objetivo:** nota de 0 a 100 com motivo por critério e regras de eliminação.

| Contexto | |
| --- | --- |
| Depende de | T09, T11 |
| Critérios | encaixe nos CNAEs, benefício ME/EPP, distância, valor, prazo para preparar, documentos |

**Passos**

1. `packages/core/src/ranking/criterios/*.ts`: uma função pura por critério que devolve `{ nota: 0..1, motivo }`.
   - Encaixe: alto 1, médio 0,6, baixo 0,3.
   - ME/EPP: exclusiva 1, cota reservada 0,5, nenhum 0; usa os campos de benefício dos itens e o teto ME/EPP da configuração quando o edital não informa.
   - Distância: serviço presencial cai linearmente até zero no limite do raio; serviço remoto ignora; equipamento usa uma estimativa de frete por faixa de distância (tabela configurável).
   - Valor: dentro da faixa 1; fora cai proporcionalmente; sigiloso 0,5 com motivo "valor sigiloso".
   - Prazo: dias úteis até a abertura; régua própria para dispensas; menos de 3 dias úteis marca alerta.
   - Documentos: neutro (0,5) no MVP, com motivo "pasta de documentos chega na fase 2".
2. `packages/core/src/ranking/calcular.ts`: soma ponderada pelos pesos da configuração, normalizada para 0 a 100.
3. `packages/core/src/ranking/eliminar.ts`: prazo encerrado, visita técnica obrigatória fora do raio (quando a ficha disser), atestado exigido que a empresa não tem (quando a ficha disser). Eliminado vai para descartados com motivo.
4. `apps/worker/src/jobs/ranking.ts`: grava `ranking`, e se a nota passar do `corte_ficha` enfileira `ficha`; se passar do `limite_alerta_imediato`, ou for dispensa aberta com encaixe, enfileira alerta imediato (T17).
5. Recalcular o ranking da empresa quando a configuração de pesos mudar (job disparado pela API).

**Testes:** tabela de casos com nota esperada; exemplo do escopo (manutenção de computadores, Eunápolis, encaixe alto, exclusiva ME/EPP, 30 km, R$ 45 mil, abre em 9 dias) dá nota alta; cada eliminação tem motivo.

**Pronto quando:** o topo do ranking de um dia real faz sentido para você e cada nota mostra seis linhas de motivo.

---

## T13. Ficha resumida

**Objetivo:** a IA lê o edital e o termo de referência e preenche a ficha com a página de cada informação.

| Contexto | |
| --- | --- |
| Depende de | T06, T10, T12 |
| Campos | objeto, itens ou lotes de interesse, datas (abertura, encerramento, sessão, impugnação, esclarecimentos), portal, critério e regime, principais exigências (atestados, visita técnica, amostra), riscos |

**Passos**

1. `packages/core/src/pdf/extrair.ts`: baixa para o armazenamento, roda `pdftotext -layout` por página; página com menos de um mínimo de caracteres passa por `pdftoppm` + `tesseract -l por`; devolve texto por página e se usou OCR. Limites de tamanho e de páginas configuráveis.
2. `packages/core/src/storage.ts`: interface de armazenamento S3 (put, get, url assinada), implementada com `@aws-sdk/client-s3`.
3. `packages/core/src/ia/prompts/ficha-resumida.ts`: entrada com marcadores `[página N]`; schema zod em que cada campo é `{ valor, pagina }`; instrução para devolver nulo quando não achar, nunca inventar.
4. `apps/worker/src/jobs/ficha.ts`: escolhe os arquivos pelo tipo (edital e termo de referência primeiro), extrai, chama a IA com o modelo de leitura, grava `ficha`. Recalcula o ranking se a ficha trouxer motivo de eliminação.
5. Arquivos acima do limite de tokens são cortados nas seções mais úteis (preâmbulo, objeto, habilitação, prazos) e a ficha marca que a leitura foi parcial.

**Testes:** extração com dois PDFs de exemplo (um com texto, um escaneado), gerados pelo próprio teste ou fictícios; prompt monta marcadores de página; schema rejeita campo sem página.

**Pronto quando:** as fichas de cinco editais reais citam a página certa ao conferir.

---

## T14. Estrutura dos leitores de diários oficiais

**Objetivo:** a base comum para ler diários: interface por formato, recorte dos atos e extração dos avisos.

| Contexto | |
| --- | --- |
| Depende de | T09, T10, T13 (extração de PDF) |
| Regra | um leitor por formato de diário, não por cidade |

**Passos**

1. `packages/core/src/diarios/leitor.ts`: interface `LeitorDiario { formato; listarEdicoes(fonte, desde): Edicao[]; baixar(edicao): Arquivo }` e registro de leitores por `formato`.
2. `packages/core/src/diarios/recortar.ts`: corta o texto da edição em atos pelos títulos comuns ("aviso de licitação", "pregão eletrônico", "dispensa", "chamamento", "extrato", "retificação", "adiamento"), guardando página inicial e final.
3. `packages/core/src/ia/prompts/aviso-diario.ts`: extrai do ato órgão, modalidade, número do processo, objeto, valor, data de abertura, onde obter o edital; devolve `nao_e_licitacao` quando o ato for outra coisa.
4. `apps/worker/src/jobs/diario.ts`: para cada `fonte_diario` ativa, lista edições novas, grava `diario_edicao`, extrai, recorta, chama a IA só nos atos com cara de licitação, grava `edital` com fonte `diario` e enfileira `triagem`.
5. `packages/core/src/diarios/vincular.ts`: liga edital do diário ao do PNCP pelo CNPJ ou nome do órgão, número do processo e data; o ranking mostra só um, com as duas fontes.
6. Vigilância: `falhas_seguidas` e `ultima_edicao_em`; depois de N dias úteis sem edição nova ou N falhas, cria alerta de sistema.

**Testes:** recorte com texto de exemplo com três atos; vínculo encontra o par; fonte que falha três vezes gera alerta.

**Pronto quando:** um leitor falso de teste passa por todo o pipeline e o aviso aparece no ranking.

---

## T15. Levantamento e leitor do diário de Itabela

**Objetivo:** o primeiro leitor real, ponta a ponta.

| Contexto | |
| --- | --- |
| Depende de | T14 |
| Levantamento | feito em 2026-12-14: `docs/diarios/itabela.md` |

O site do diário de Itabela (`diario.io.org.br/349`) proíbe robôs no `robots.txt`, então ele não é raspado. Itabela é lida pela API pública do Portal da Transparência da IMAP (`https://api.imap.org.br`, órgão `1686`), que traz licitações e contratações diretas já estruturadas. Não há edição nem PDF para recortar.

**Passos**

1. Ler `docs/diarios/itabela.md` inteiro antes do código.
2. Cliente `imap-transparencia` em `packages/core/src/diarios/formatos/imap-transparencia.ts`: `GET /api/Licitacoes` e `GET /api/ContratacaoDireta` com `cod_orgao_org`, uma chamada de cada por rodada, pausa entre elas, user-agent identificando o sistema, timeout e nova tentativa com espera crescente em 429 e 5xx. Validar a resposta com zod.
3. Converter para edital: deduplicar `Licitacoes` por `detalhes`; em `ContratacaoDireta` usar só `tabela: 2`. Objeto, modalidade, número, data da sessão e situação vêm prontos, então o edital vai direto para a triagem, sem recorte nem IA de leitura de diário. Passar pelo vínculo com o PNCP da T14.
4. A interface `LeitorDiario` da T14 fala de edições e PDF e não serve para este formato. Decidir se o formato entra como outra implementação no mesmo job `diario` (com um método que devolve editais) ou como coletor próprio, e registrar em `docs/plano/decisoes.md`. Guardar o `cod_orgao_org` na fonte do município.
5. Fixtures: `packages/core/test/__fixtures__/imap/contratacao-direta.json` já tem linhas reais (dados públicos); acrescentar uma resposta curta de `Licitacoes` com linhas repetidas por contrato.
6. Cadastrar Itabela no seed de exemplo com o formato `imap-transparencia` e o código `1686`.

**Testes:** o cliente contra as fixtures devolve uma licitação por `detalhes`, ignora as linhas `tabela: 4` e respeita a pausa e as novas tentativas (`fetch` falso).

**Pronto quando:** as licitações e dispensas que Itabela cadastra no portal num dia entram no ranking no mesmo dia, junto com as do PNCP.

---

## T16. Leitores das cidades próximas

**Objetivo:** cobrir as cidades próximas agrupadas pelo formato do diário.

| Contexto | |
| --- | --- |
| Depende de | T15 e a lista de cidades do Wellington |

**Passos**

1. Levantamento de cada cidade da lista em `docs/diarios/levantamento.md`: endereço, formato, PDF com texto ou imagem, observações. Cidades que já publicam no PNCP com regularidade ficam marcadas; podem não precisar de leitor.
2. Implementar primeiro o formato que cobre mais cidades; depois os outros, em ordem de quantas cidades cobrem. Um PR por formato.
3. Cidade com página própria fora de qualquer padrão só ganha leitor se o levantamento mostrar volume que compense; senão, registrar como pendência.

**Testes:** fixtures por formato, como na T15.

**Pronto quando:** cada cidade da lista tem leitor ativo ou motivo registrado para não ter.

---

## T17. Alertas no Abby Licit

**Objetivo:** montar e enviar o resumo diário e os alertas imediatos pelo AbbyChat, e receber os comandos de resposta.

| Contexto | |
| --- | --- |
| Depende de | T12; contrato combinado com a T18 |
| Modelos | resumo diário, alerta imediato, dispensa nova, aviso do sistema (nomes vindos da configuração, depois de aprovados pela Meta) |

**Contrato com o AbbyChat**

- Envio: `POST {ABBYCHAT_URL}/integracoes/abby-licit/mensagens` com corpo `{ idempotencia, destino, modelo, idioma: "pt_BR", parametros: string[], texto_livre? }`. Cabeçalhos `X-Abby-Timestamp` e `X-Abby-Assinatura` (HMAC-SHA256 de `timestamp + "." + corpo` com `ABBYCHAT_SEGREDO`). Resposta `{ id, situacao }`.
- Comandos: o AbbyChat encaminha as mensagens do número de destino que começam com uma palavra de comando para `POST {API}/webhooks/abbychat` com a mesma assinatura e corpo `{ de, texto, recebido_em }`. O Abby Licit responde com `{ resposta }`, que o AbbyChat envia como texto livre (dentro da janela de 24 horas).
- O caminho exato da rota do lado AbbyChat é decidido na T18; registre em `decisoes.md`.

**Passos**

1. `packages/core/src/alertas/montar.ts`: textos e parâmetros de cada modelo. Resumo: os 5 melhores editais novos desde o último resumo, cada um com número, nota, órgão, cidade, valor e data. Imediato e dispensa: um edital. Sem dados que não estejam no edital.
2. `packages/core/src/alertas/abbychat.ts`: cliente HTTP com assinatura, idempotência e novas tentativas.
3. `apps/worker/src/jobs/alertas.ts`: resumo no `hora_resumo` (fuso `America/Bahia`), imediato quando enfileirado pelo ranking, prazo chegando (3 dias e 1 dia antes do encerramento dos editais marcados como "serve"). Grava `alerta`. Nunca reenviar o mesmo edital no mesmo tipo de alerta.
4. `apps/api/src/rotas/webhook-abbychat.ts`: valida assinatura e janela de tempo de 5 minutos, aceita só o número de destino configurado, interpreta `detalhes N`, `descartar N`, `serve N`, `ajuda`. N é o número do edital no último resumo enviado.
5. Sem os modelos aprovados, o envio fica desligado por configuração e o painel mostra o resumo do dia.

**Testes:** montagem do resumo; assinatura conferida e recusada; comando com número inexistente responde com ajuda; resumo não repete edital.

**Pronto quando:** com o AbbyChat da T18 em homologação, o resumo chega no WhatsApp no horário e `descartar 2` muda o painel.

---

## T18. Lado AbbyChat da integração (repositório abby-chat)

**Objetivo:** permitir que o AbbyChat envie os modelos de mensagem a pedido do Abby Licit e encaminhe os comandos.

| Contexto | |
| --- | --- |
| Repositório | `abby-chat` (Python, FastAPI), não este |
| Depende de | contrato da T17 |

**Passos**

1. Antes de escrever código, ler como o AbbyChat já envia mensagens pela API oficial do WhatsApp e onde ficam as rotas de integração; seguir o padrão existente.
2. Rota de envio protegida pela assinatura HMAC do contrato, que chama o envio de modelo já existente.
3. Encaminhamento: mensagens recebidas do número configurado e que começam com uma palavra de comando vão para o webhook do Abby Licit, e a resposta volta como texto livre. As demais mensagens desse número seguem o fluxo normal do AbbyChat.
4. Configuração por ambiente: URL do Abby Licit, segredo, número autorizado, palavras de comando.
5. Testes no padrão do repositório.

**Pronto quando:** em homologação, o Abby Licit envia um resumo e recebe a resposta de um comando, e nenhum cliente do provedor é afetado.

---

## T19. Painel

**Objetivo:** as telas de uso diário.

| Contexto | |
| --- | --- |
| Depende de | T12, T13 |

**Passos**

1. API: `GET /editais?ordem=nota&tipo=&uf=&modalidade=&busca=&aba=ativos|descartados|marcados`, paginado; `GET /editais/:id` com classificação, ranking, itens, ficha e arquivos; `POST /editais/:id/feedback`; `GET /painel/saude` (últimas coletas, falhas, leitores de diário, custo do dia e do mês).
2. Tela Editais (`/`), como em `docs/design/telas.md` e no protótipo `docs/design/prototipo/editais.html`: ranking do dia com nota, motivo resumido, órgão, cidade, valor, prazo e etiqueta de dispensa ou de diário, usando os componentes `NotaSelo`, `PrazoChip`, `TipoChip`, `FonteChip`, `DispensaChip`, `Valor`, `MotivoRanking`, `PontoNovo` e `BotoesFeedback`.
3. Tela Edital: as seis linhas de motivo, a ficha com a página de cada campo (`CitacaoPagina`) e o PDF aberto na página pelo `VisualizadorPdf`, itens, link do portal, botões "serve", "não serve" e "descartar".
4. Abas Descartados (com motivo) e Marcados.
5. Tela Saúde: execuções de coleta, leitores de diário com última edição, custo de IA por dia num gráfico simples, alertas de sistema.

**Testes:** rotas com filtros; componente do motivo do ranking.

**Pronto quando:** dá para fazer a rotina inteira pelo celular: abrir o resumo, ver a ficha, marcar.

---

## T20. Feedback ajusta os termos

**Objetivo:** "serve" e "não serve" melhoram o filtro com a sua aprovação.

| Contexto | |
| --- | --- |
| Depende de | T19 |

**Passos**

1. `packages/core/src/filtro/sugerir.ts`: a partir dos "não serve", encontra termos frequentes nos objetos que não aparecem nos "serve" e sugere como termos de excluir; dos "serve" que só passaram pela IA, sugere termos de incluir.
2. Job semanal grava `sugestao_termo` com o número de evidências.
3. Painel: lista de sugestões na aba CNAEs, com aceitar e recusar. Aceitar cria o termo com origem `feedback`.
4. Métrica do critério de saída: por dia, quantos dos 10 primeiros foram marcados "serve" contra "não serve"; gráfico na tela Saúde.

**Testes:** sugestão aparece depois de três "não serve" com o mesmo termo; termo recusado não volta.

**Pronto quando:** as sugestões aparecem e a métrica de relevância do topo é mostrada por dia.

---

## T21. Implantação, backup e monitoramento

**Objetivo:** colocar o MVP no servidor do AbbyChat com segurança.

| Contexto | |
| --- | --- |
| Depende de | todas as anteriores |
| Servidor | o mesmo do AbbyChat, em projeto Compose separado |

**Passos**

1. `infra/Dockerfile.api`, `infra/Dockerfile.worker` (com poppler-utils, tesseract-ocr e tesseract-ocr-por), `infra/Dockerfile.web` (build e arquivos estáticos). Imagens com usuário não root.
2. `infra/docker-compose.prod.yml`: api, worker, postgres, redis e, se escolhido, minio; volumes nomeados; rede própria; só a api e o web expostos para o Nginx local.
3. `infra/nginx/abby-licit.conf.exemplo`: subdomínio, HTTPS, proxy para api e arquivos do web.
4. `infra/backup.sh`: `pg_dump` diário compactado, guardado fora do servidor (bucket), com retenção configurável; instrução de restauração testada em `docs/operacao.md`.
5. Migrações rodam num passo próprio da implantação, antes de subir a api.
6. Monitoramento: alerta de sistema pelo AbbyChat quando a coleta passa 3 horas sem sucesso, um leitor de diário para, o custo chega a 80% do teto ou um backup falha.
7. `docs/operacao.md`: como implantar, atualizar, ver logs, restaurar backup, trocar segredos.

**Pronto quando:** o sistema roda no servidor por uma semana com coleta, ranking, diários e resumo diário sem intervenção, e um backup foi restaurado numa base de teste.

---

## Saída da fase 1

Por duas semanas seguidas, a maioria dos 10 primeiros do ranking diário foi marcada "serve" (métrica da T20). Registre a data em `progresso.md` e comece a fase 2.
