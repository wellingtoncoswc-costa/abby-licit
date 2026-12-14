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
- [x] T13 (2026-12-14) Ficha resumida: extração de PDF com OCR e armazenamento S3 no core, prompt com arquivo e página por campo, job `ficha` (até 3 arquivos, edital e TR primeiro), eliminação por visita técnica obrigatória fora do raio
- [x] T14 (2026-12-14) Estrutura dos leitores de diários: `LeitorDiario` e registro por formato, recorte de atos, prompt do aviso, job `diario` (edição → atos → IA → edital `diario` → triagem), vínculo com o PNCP, vigilância por falhas e dias sem edição (migração `0005`)
- [x] T15 (2026-12-14) Itabela pela API da IMAP (o diário em PDF proíbe robôs): coletor `imap-transparencia` em `core/diarios/formatos`, `fonte_diario.codigo_orgao` (migração `0008`), Itabela no seed, fila `diario` sobe sem a chave da IA
- [ ] T16 Leitores das cidades próximas — **levantamento feito em 2026-12-14** (`docs/diarios/levantamento.md`: 151 das 196 cidades já têm PNCP regular; 6 usam a IMAP e só falta o `cod_orgao_org`); leitores novos dependem de AMM-MG e das 4 cidades da Bahia ainda sem plataforma
- [x] T17 (2026-12-14) Alertas pelo Telegram (no lugar do AbbyChat): cliente da Bot API, textos, jobs de resumo, imediato, prazo e sistema, comandos por polling (migrações `0006` e `0007`)
- [x] T18 (2026-12-14) Cancelada: os alertas saem pelo Telegram, sem integração com o AbbyChat
- [x] T19 (2026-12-14) Painel: rotas `/editais` (filtros, abas, paginação), `/editais/:id`, feedback com desfazer, `/arquivos/:id` e `/painel/saude`; telas Editais, Edital (ficha com página, PDF) e Saúde
- [x] T20 (2026-12-14) Feedback ajusta os termos: `sugerirTermos` no core, tabela `sugestao_termo` única por CNAE/termo/tipo (migração `0009`), job semanal (segunda, 3h), rotas de aceitar e recusar, sugestões na aba CNAEs e a relevância do topo por dia na Saúde
- [x] T21 (2026-12-14, no ar em 127.0.0.1 desde 12:30; falta Nginx e certificado) Implantação, backup e monitoramento: Dockerfiles (api, worker com poppler e tesseract, web), `docker-compose.prod.yml`, vhost de exemplo do Nginx, `backup.sh` com restauração testada e `docs/operacao.md`; alerta de coleta parada. Falta aplicar no servidor (Nginx, certificado e cron: passos 5 e 6 de `docs/operacao.md`)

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
- T12/T13: o ranking elimina prazo encerrado, "nenhum CNAE combina" e visita técnica obrigatória fora do raio (vinda da ficha). O atestado que a empresa não tem espera a pasta de documentos (fase 2).
- T12: as filas `ficha` e `alerta` existem e recebem jobs sem consumidor (T13 e T17). O alerta imediato sai para nota >= `limite_alerta_imediato` ou dispensa com encaixe.
- T12: o recálculo por mudança de configuração é uma sondagem a cada 10 min (ranking calculado antes de `configuracao.atualizado_em`), não um job disparado pela API; a API não tem BullMQ. Qualquer campo da configuração dispara o recálculo.
- T12: o critério de prazo usa `data_encerramento` (fallback: sem data, 0,5); o benefício ME/EPP vem dos itens, que só são buscados para objeto genérico; sem itens vale o `teto_me_epp` da configuração.
- T12: sem `valor_max` na empresa, qualquer valor conta como "dentro da faixa" (editais de R$ 75 milhões ficam com nota de valor 1); definir a faixa em Configurações. Wellington: conferir se o topo do ranking dos 45 editais classificados faz sentido (rodado no banco de desenvolvimento).
- T13: testada em 5 editais reais do banco de desenvolvimento (os de maior nota), com `IA_MODELO_LEITURA` = `claude-sonnet-5-5` e entrada limitada a 150 mil caracteres: custo de US$ 0,73 no total. Conferência automática por palavras: 89 de 101 campos aparecem na página citada (as exceções são sobretudo "riscos", paráfrases). Falta a conferência manual do Wellington para fechar o "Pronto quando" (cinco fichas em `ficha`, arquivos em `editais/<id>/` no MinIO).
- T13: o limite de entrada padrão é 400 mil caracteres (~100 mil tokens); acima, a ficha lê só preâmbulo, objeto, habilitação e prazos e marca `leitura_parcial`. Limites de tamanho e de páginas do PDF estão em `OPCOES_EXTRACAO` (50 MB, 300 páginas), ainda sem tela de configuração.
- T13: o armazenamento não tem URL assinada (`storage.ts`); acrescentar quando o painel abrir o arquivo (T19). Edital com vários arquivos repetidos (por exemplo edital e edital retificado) lê os três primeiros por prioridade, sem deduplicar.
- T13/T21: a imagem do worker precisa de `poppler-utils` e `tesseract-ocr` com `tesseract-ocr-por`. O bucket do S3 tem de existir antes da primeira ficha.
- T15 (levantamento de 2026-12-14): a interface `LeitorDiario` da T14 (edições e PDF) não serve para a API da IMAP, que traz licitações prontas; decidir o encaixe na implementação. Faltam confirmar o limite de requisições por minuto, o fuso das datas e a URL de download dos arquivos (ver `docs/diarios/itabela.md`).
- T14: ainda não há leitor real registrado (T15); sem formato registrado, uma fonte ativa conta falha a cada hora e gera alerta de sistema. A fila `diario` roda de hora em hora e só funciona com `ANTHROPIC_API_KEY`.
- T14: o vínculo com o PNCP só olha o PNCP já coletado no momento da leitura do diário (últimos 120 dias, mesmo município). Se o PNCP publicar o edital depois do diário, os dois aparecem no ranking; falta um passo no upsert do PNCP que ligue o edital de diário já existente.
- T14: o diário não traz CNPJ, então o órgão do diário é gravado com a chave `diario:<ibge>:<nome>` no lugar do CNPJ (coluna `orgao.cnpj`). Com o aviso, `data_encerramento` recebe a data de abertura até a ficha achar o encerramento.
- T14: os limites de vigilância estão em `configuracao` (`diario_falhas_max` = 3, `diario_dias_sem_edicao` = 5), sem tela ainda. A leitura de diário usa `IA_MODELO_TRIAGEM`; retificação e adiamento são recortados como atos mas não vão para a IA (T30).
- T14: o ranking de um edital de diário vinculado ao PNCP não é calculado (só o do PNCP); "mostra as duas fontes" fica para o painel (T19).
- Wellington (T17): criar o bot no @BotFather, pôr o token em `TELEGRAM_BOT_TOKEN` (`.env`, nunca no repositório), mandar `/start` ao bot para ver o id do chat e colar em Configurações > Alertas. Sem isso, nenhum alerta sai. O worker em produção precisa de saída HTTPS para `api.telegram.org`.
- T17: os comandos usam long polling com o `offset` só na memória; depois de um reinício, o último comando pode ser tratado de novo (`serve` e `descartar` são idempotentes). Dois workers ao mesmo tempo disputariam o polling (HTTP 409 no Telegram): manter 1 instância.
- T17: `alerta.modelo_whatsapp` e `configuracao.whatsapp_destino` foram apagados (nunca houve envio por WhatsApp). O ranking continua pedindo alerta imediato também para dispensa com nota baixa; o resumo só lista nota >= `corte_ficha`.
- T17: o aviso de prazo olha só editais marcados "serve" pelo comando (a tela de feedback é a T20) e calcula os dias em dias corridos, de hora em hora; um edital marcado a menos de 1 dia do encerramento só avisa "1 dia".
- T19: o PDF abre no visualizador nativo do navegador (`iframe` com `#page=N`), por uma rota autenticada da API; sem busca no texto nem painel lateral próprio (trocar por pdf.js se fizer falta). A citação "arquivo N" da ficha é o N-ésimo arquivo da lista do edital, na ordem do cadastro.
- T19: a aba Descartados mostra os eliminados pelo ranking e os descartados por você; os descartes da triagem (sem nota) não aparecem, só nos logs. A lista usa filtros em linha (busca, tipo, modalidade, ordem, só dispensas); UF, faixa de valor e fonte existem na API mas não na tela. Ficaram de fora o `Popover`/`Drawer` de filtros, o deslize do cartão no celular e a lista com edital ao lado em telas largas.
- T19: o "novo" (`PontoNovo`) usa a data da última visita guardada no navegador (`abby-ultima-visita`); o prazo do cartão conta dias corridos. Vale conferir a rotina no celular de verdade (o "Pronto quando"), o que exige um usuário criado (`usuario:criar`).

- T15: rodada real em 2026-12-14 contra a API da IMAP: 14 editais em andamento e recentes, 0 linhas inválidas (só leitura, nada gravado). Nenhum tinha sessão futura naquele dia, então a triagem os descartaria por "prazo encerrado"; falta ver um edital novo de Itabela chegar ao ranking no dia em que for cadastrado (o teste de ponta a ponta usa dados fictícios).
- T15: o formato `imap-transparencia` mapeia modalidade para os códigos do PNCP: pregão eletrônico 6, presencial 7, concorrência 4 (com `[LICITANET]` no objeto) ou 5, credenciamento 12, dispensa 8, inexigibilidade 9. Tomada de preço, convite e chamada pública ficam sem código e a triagem as descarta (modalidade fora das ativas). Só entram licitações "Em Andamento" cadastradas há até 90 dias ou com sessão futura, e dispensas "Em Andamento".
- T15: a API da IMAP não traz valor; o edital entra com valor nulo (a triagem não filtra por valor nesse caso). A sessão serve de prazo (`data_encerramento`). O PDF do edital de Itabela ainda não tem endereço confirmado (ver `docs/diarios/itabela.md`), então a ficha (T13) não roda para eles.
- T15: o vínculo com o PNCP agora exige o mesmo prefixo de processo (`DISP017/2026` não casa com `PP017/2026`), ou objeto parecido quando um dos lados vem sem prefixo. Isso vale também para os diários em PDF da T14.
- T16: cada cidade que usar a IMAP precisa só do `cod_orgao_org` (página "Dados abertos" do portal de transparência dela) cadastrado em Configurações > Diários com o formato `imap-transparencia`; conferir também o `robots.txt` e os termos de cada portal.
- T20: a sugestão sai de três editais (`minimo`) com a mesma palavra ou par de palavras no objeto, e só considera o objeto (não os itens). Excluir: três "não serve" e nenhum "serve" do CNAE. Incluir: três "serve" que o filtro por termos não achou e só a IA ligou ao CNAE, sem nenhum "não serve". O "não serve" de um edital vale para os CNAEs que a IA ou os termos ligaram a ele. "Descartar" não conta como sugestão (é só tirar da lista).
- T20: sugestão pendente que deixa de se sustentar (por exemplo, apareceu um "serve") continua na lista até você recusar; aceita e recusada nunca voltam. Termo aceito vale no filtro em até 5 minutos (cache dos perfis da triagem) e só para editais novos.
- T20: a métrica da Saúde conta, por dia (Bahia) em que o edital entrou no ranking, os 10 de maior nota e o último feedback de cada um; a meta do MVP ("a maioria do topo marcada como relevante por duas semanas") precisa de você usando os botões.
- Wellington (T16): abrir a página "Dados abertos" do portal de transparência de Itapebi, Pau Brasil, Itaju do Colônia, São José da Vitória, Firmino Alves e Floresta Azul (`https://transparencia.<cidade>.ba.gov.br`), copiar o `cod_orgao_org` de cada uma e cadastrar em Configurações > Diários (formato `imap-transparencia`). Tem de ser feito no navegador (a página é montada por JavaScript). Também conferir se `diariomunicipal.com.br` abre daí e o que o `robots.txt` dele diz (daqui a conexão é recusada).
- T16: a cobertura do PNCP por cidade vem de `npm run cobertura-pncp` (35 min, uma chamada por cidade e modalidade, pausa de 2,5 s); é um piso, pois só conta o que foi publicado no PNCP. `ClientePncp.contar` lê só a primeira página para isso.
- Wellington (T21): no servidor, rodar com `sudo` o passo 5 de `docs/operacao.md` (vhost do Nginx e certificado do certbot para `abbylicit.abbysystems.com.br`); eu não tenho `sudo` aqui. Criar o `infra/.env` de produção com segredos novos (nunca os do desenvolvimento) e, para o backup valer de verdade, um bucket em outro servidor (`BACKUP_S3_*`).
- T21: a pilha foi construída e testada aqui com um projeto Compose descartável (migração, API saudável, painel, login com cookie `Secure`, coleta real do PNCP com 306 editais, backup, restauração com contagens iguais e alerta de falha do backup). Esse teste foi apagado (`down -v`); a produção ainda não foi subida. A primeira coleta começa assim que o worker sobe e pode levar 429 do PNCP por um tempo.
- T21: o `s3` (SeaweedFS) não tem login e fica só na rede interna do projeto; o `pg_dump` não guarda os PDFs (o PNCP os devolve). As imagens somam cerca de 1,4 GB e usam o `tsx` em produção (sem etapa de build do TypeScript).
- T21: "o sistema roda por uma semana sem intervenção" (o "Pronto quando") só se confirma depois de subir em produção e deixar uma semana.
- T21 (2026-12-14, 12:30): a produção subiu em `~/abby-licit-prod` (projeto Compose `abby-licit-prod`, API em `127.0.0.1:18210`, painel em `127.0.0.1:18211`, `infra/.env` com segredos novos, chave da IA e token do Telegram copiados do ambiente de desenvolvimento e do `credentials.md`). Dados iniciais semeados, primeiro backup local feito e cron `30 2 * * *` instalado para o usuário. A semana sem intervenção do "Pronto quando" conta daqui, mas só vale de verdade depois do Nginx e do certificado, e com `usuario:criar` e o chat do Telegram configurados.
- T21: subir a produção achou um defeito que o teste de uma execução só não pegou: o passo `s3-bucket` falhava quando o bucket já existia, o que derrubaria toda atualização. Corrigido neste PR (agora aceita `already exists`) e conferido com um segundo `up -d`.
