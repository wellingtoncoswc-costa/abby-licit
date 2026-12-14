# Progresso

Uma linha por tarefa; marque com a data quando o PR entrar.

## Fase 1

- [x] T01 (2026-12-13) Monorepo e ferramentas
- [x] T02 (2026-12-13) Banco de dados e migrações
- [x] T03 (2026-12-13) API base e login
- [x] T04 (2026-12-13) Painel base e tela de configurações
- [x] T05 (2026-12-13) Seeds: municípios, empresa e CNAEs de exemplo
- [x] T06 (2026-12-13) Cliente PNCP de produção
- [x] T07 (2026-12-13) Jobs de coleta
- [x] T08 (2026-12-13) Órgãos, esfera e região: `classificarOrgao`, `editalNaRegiao`, `upsertEdital` grava o órgão e liga o edital (também os antigos)
- [x] T09 (2026-12-13) Filtro por termos: `filtrar` em core, job `triagem` no worker (cache de perfis 5 min, itens de objeto genérico), fila `classificacao`
- [x] T10 (2026-12-13) Cliente central de IA e controle de custo: `chamar` e lote em `packages/core/src/ia`, armazém no banco, teto diário com alerta a 80% e 100%, regra de lint contra o SDK fora de `ia/`
- [x] T11 (2026-12-13) Classificação por CNAE: prompt em `core/ia/prompts`, job `classificacao` (hash, direto ou lote, adia no teto), coletor de lotes a cada 15 min, tabela `lote_ia` (migração `0003`), fila `ranking`
- [x] T12 (2026-12-14) Ranking: critérios e `calcularRanking` em `core/ranking`, job `ranking` (grava nota, pede ficha e alerta), faixas de frete na configuração (migração `0004`), recálculo quando a configuração muda
- [ ] T13 Ficha resumida
- [ ] T14 Estrutura dos leitores de diários oficiais
- [ ] T15 Levantamento e leitor do diário de Itabela
- [ ] T16 Leitores das cidades próximas
- [ ] T17 Alertas no Abby Licit
- [ ] T18 Lado AbbyChat da integração (repositório abby-chat)
- [ ] T19 Painel
- [ ] T20 Feedback ajusta os termos
- [ ] T21 Implantação, backup e monitoramento

## Fase 2

- [ ] T22 Pasta de documentos: cadastro e upload
- [ ] T23 Leitura do documento pela IA
- [ ] T24 Alertas de vencimento
- [ ] T25 Ficha completa do edital
- [ ] T26 Documentos exigidos por edital
- [ ] T27 Declarações preenchidas
- [ ] T28 Querido Diário como segunda fonte
- [ ] T29 Busca por semelhança
- [ ] T30 Retificações, adiamentos e cancelamentos

## Fase 3

- [ ] T31 Itens da proposta
- [ ] T32 Cálculo de preço
- [ ] T33 Fornecedores
- [ ] T34 Pedido de cotação
- [ ] T35 Registro das cotações
- [ ] T36 Preço de equipamentos com frete, imposto e garantia
- [ ] T37 Geração da proposta
- [ ] T38 Pacote de habilitação
- [ ] T39 Base de preços e histórico homologado
- [ ] T40 Apoio à sessão e rascunhos

## Pendências encontradas

- T07/T08: o PNCP traz `codigoIbge` de município que pode não existir na tabela `municipio` (FK de `edital.municipio_ibge`); trocar por nulo quando não existir antes de gravar.
- T07: `listarItens` lê a lista numa só chamada; se a API passar a paginar itens, paginar.
- T07: os jobs de triagem entram na fila `triagem` e ficam esperando; a T09 cria o consumidor.
- Wellington: chave `ANTHROPIC_API_KEY` e resultado do spike (`npm run spike`) para a seção "Resultado do spike" de `decisoes.md`.
- T08/T09: a distância até a cidade base não é gravada; `editalNaRegiao` calcula na triagem a partir de `municipio` (a T09 carrega as coordenadas do município do edital e da base).
- T09: conferir a taxa de passagem sobre a coleta de um dia real contra o spike (não medida: os testes usam fixtures).
- T09: `empresa.atende_fora` desliga a exigência de raio para serviço presencial; confirmar se é o sentido desejado.
- T09/T11: o job de triagem enfileira `classificacao`, que ainda não tem consumidor (T11).
- T10: a tabela de preços (`ia/precos.ts`, nov/2026) vem do spike; conferir na página de preços da Anthropic antes de confiar no teto. Modelo fora da tabela falha em vez de custar zero.
- T10: `spike/` fica fora da regra de lint do SDK (script de medição). `lerLote` grava custo a cada leitura; o chamador lê cada lote uma vez e guarda o id (não há coluna para ele ainda).
- T10: o cliente usa `messages.create` com `output_config` e valida o JSON com zod. Chamada real conferida em 2026-12-13 com `claude-haiku-5-5` (309 tokens de entrada, 64 de saída, US$ 0,000063); o cache de prompt ainda não foi exercitado, pois o prompt de teste era curto.
- T11: amostra de 45 editais classificados em coleta real gerada em `dados/amostra-classificacao.md` (fora do git); falta a revisão manual do Wellington para fechar o "Pronto quando". Passagem de 3,0% e custo em `decisoes.md`. As dispensas (modalidade 8) não entraram: a consulta deu HTTP 429; repetir a coleta delas.
- T11: o caminho em lote manda um lote por edital (sem agrupar); agrupar se o volume justificar. A classificação não guarda `chamada_ia_id` (o `chamar` não devolve o id).
- T11: `usar_lote` está desligado por padrão; sem ele tudo vai pelo caminho direto. A fila `ranking` ainda não tem consumidor (T12).
- T09/T11: o `jobId` da classificação agora leva o hash do edital, para um edital alterado ser reclassificado (antes o id repetido era ignorado por 7 dias).
- T12: eliminação por visita técnica fora do raio e atestado que a empresa não tem fica para a T13, que define os dados da ficha; hoje elimina só prazo encerrado e "nenhum CNAE combina".
- T12: as filas `ficha` e `alerta` existem e recebem jobs sem consumidor (T13 e T17). O alerta imediato sai para nota >= `limite_alerta_imediato` ou dispensa com encaixe.
- T12: o recálculo por mudança de configuração é uma sondagem a cada 10 min (ranking calculado antes de `configuracao.atualizado_em`), não um job disparado pela API; a API não tem BullMQ. Qualquer campo da configuração dispara o recálculo.
- T12: o critério de prazo usa `data_encerramento` (fallback: sem data, 0,5); o benefício ME/EPP vem dos itens, que só são buscados para objeto genérico; sem itens vale o `teto_me_epp` da configuração.
- T12: sem `valor_max` na empresa, qualquer valor conta como "dentro da faixa" (editais de R$ 75 milhões ficam com nota de valor 1); definir a faixa em Configurações. Wellington: conferir se o topo do ranking dos 45 editais classificados faz sentido (rodado no banco de desenvolvimento).
