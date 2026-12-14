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
- [ ] T10 Cliente central de IA e controle de custo
- [ ] T11 Classificação por CNAE
- [ ] T12 Ranking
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
