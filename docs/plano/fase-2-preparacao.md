# Fase 2: Preparação

A fase 2 ajuda a decidir e preparar as disputas: pasta de documentos com alertas de vencimento, ficha completa do edital, lista do que falta por edital, Querido Diário como segunda fonte, alerta de retificação e busca por semelhança. Ela começa depois da saída da fase 1 e termina quando você usar a ficha e a pasta para preparar as primeiras disputas.

Antes de começar: a pasta guarda documentos reais da empresa. Eles ficam só no armazenamento e no banco do servidor, nunca no repositório, e vale tornar o repositório privado antes da T22.

---

## T22. Pasta de documentos: cadastro e upload

**Objetivo:** guardar os documentos de habilitação da empresa com tipo e validade.

| Contexto | |
| --- | --- |
| Depende de | fase 1 |
| Tabela nova | `documento`: id, empresa_id, grupo (`juridica`, `fiscal`, `economica`, `tecnica`, `declaracao`), tipo, numero, emissor, emitido_em, valido_ate, chave_armazenamento, nome_arquivo, paginas, situacao (`pendente_confirmacao`, `valido`, `vencido`, `substituido`), confirmado_por, substitui_id |

**Passos**

1. Migração da tabela e catálogo de tipos em `packages/core/src/documentos/tipos.ts`: contrato social, cartão CNPJ, documentos dos sócios, certidão federal (Receita e PGFN), FGTS, CNDT, estadual, municipal, balanço, falência e recuperação judicial, atestado de capacidade técnica, registro profissional, declarações. Cada tipo diz se tem validade e o link oficial de emissão (só o link; a emissão é manual).
2. API: upload por URL assinada do armazenamento, `GET/POST/PUT/DELETE /documentos`, download por URL assinada de curta duração.
3. Painel: tela Pasta com os grupos, situação colorida por validade, upload por arrastar, histórico de versões de cada tipo.
4. Um documento novo do mesmo tipo marca o anterior como `substituido`.

**Testes:** upload e listagem; substituição; situação calculada pela data.

**Pronto quando:** você sobe todos os documentos atuais da empresa e a pasta mostra o que está válido e o que venceu.

---

## T23. Leitura do documento pela IA

**Objetivo:** a IA lê tipo, número e validade escritos no documento, e você confirma.

| Contexto | |
| --- | --- |
| Depende de | T22, T10, T13 (extração de PDF) |

**Passos**

1. `packages/core/src/ia/prompts/documento.ts`: entrada com marcadores de página; saída `{ tipo, numero, emissor, emitido_em, valido_ate, pagina }` com nulo quando não achar.
2. Job `documento-ler` disparado no upload; grava como `pendente_confirmacao` com os campos sugeridos.
3. Painel: confirmação lado a lado (PDF na página e campos editáveis).
4. Certidões sem data de validade escrita usam a regra configurável do tipo (por exemplo, validade padrão em dias) e marcam "validade estimada".

**Testes:** prompt e schema com textos fictícios de certidão; validade estimada.

**Pronto quando:** a IA acerta tipo e validade da maioria dos seus documentos e nada fica válido sem sua confirmação.

---

## T24. Alertas de vencimento

**Objetivo:** avisar antes de um documento vencer e quando um edital bom abre depois do vencimento.

| Contexto | |
| --- | --- |
| Depende de | T23, T17 |

**Passos**

1. Job diário: documentos que vencem em 15 e 5 dias geram alerta `documento` (novo modelo de WhatsApp, a ser aprovado) e e-mail se configurado (SMTP por ambiente, opcional).
2. Para cada edital marcado "serve" ou acima do corte, verificar documentos que vencem antes da data de abertura e incluir o aviso no alerta e na tela do edital.
3. Link oficial de emissão no alerta e na pasta.

**Testes:** datas limite (15, 5, 0 dias); edital que abre depois do vencimento.

**Pronto quando:** você recebe o aviso 15 e 5 dias antes de cada vencimento.

---

## T25. Ficha completa do edital

**Objetivo:** leitura completa com todos os campos do escopo e riscos.

| Contexto | |
| --- | --- |
| Depende de | T13 |
| Campos novos | documentos de habilitação (lista), exigências técnicas (atestados, quantidades mínimas, equipe, visita, amostra), execução (prazo, local, garantia, SLA), pagamento e penalidades (prazo de pagamento, multas, garantia contratual), riscos (prazo curto em cidade distante, amostra obrigatória, exigência que parece restringir a disputa) |

**Passos**

1. `packages/core/src/ia/prompts/ficha-completa.ts` com o modelo de leitura; cada item de lista com página.
2. Leitura de todos os arquivos relevantes da contratação, não só edital e termo de referência; documentos grandes processados por partes e juntados.
3. Disparo automático para os N primeiros do dia (configurável) e manual pelo botão "ler completo" no painel.
4. Painel: ficha em seções, com página clicável.

**Testes:** junção de partes; schema com página obrigatória.

**Pronto quando:** a ficha completa de três editais reais confere com a leitura que você faria.

---

## T26. Documentos exigidos por edital

**Objetivo:** comparar o que o edital pede com a pasta e ligar o critério de documentos do ranking.

| Contexto | |
| --- | --- |
| Depende de | T22, T25 |
| Tabela nova | `documento_exigido`: id, edital_id, descricao, tipo_mapeado, pagina, obrigatorio |

**Passos**

1. Mapear cada exigência da ficha completa para um tipo do catálogo (regra por palavras e, se preciso, IA com o modelo menor).
2. Checklist por edital: tem válido, falta, vence antes da disputa.
3. Critério Documentos do ranking passa a usar a proporção de exigências atendidas, em vez do valor neutro.
4. Mostrar o checklist na tela do edital e incluir "falta X" no resumo diário.

**Testes:** mapeamento de exigências comuns; nota de documentos com 0, metade e todas atendidas.

**Pronto quando:** cada edital com ficha completa mostra o que falta, e a nota muda quando você sobe um documento.

---

## T27. Declarações preenchidas

**Objetivo:** gerar as declarações padrão com os dados da empresa, prontas para revisar e assinar.

| Contexto | |
| --- | --- |
| Depende de | T22 |
| Declarações | ME/EPP, menor aprendiz e trabalho infantil, inexistência de fato impeditivo, e outras que você adicionar como modelo |

**Passos**

1. `packages/core/src/documentos/gerar.ts`: preenchimento de modelos DOCX com docxtemplater e conversão para PDF com LibreOffice headless no container do worker.
2. Tabela `modelo_documento` (empresa_id, nome, arquivo, campos) e tela para subir modelos próprios.
3. Campos: dados da empresa, do representante, número e órgão do edital, data e cidade.
4. Saída em DOCX editável e PDF; a assinatura é sua, fora do sistema.

**Testes:** preenchimento de um modelo fictício; campo faltando gera erro claro.

**Pronto quando:** você gera as declarações de um edital real com os dados certos.

---

## T28. Querido Diário como segunda fonte

**Objetivo:** ampliar a cobertura de diários municipais com a API do Querido Diário.

| Contexto | |
| --- | --- |
| Depende de | T14 |
| API | `https://api.queridodiario.ok.org.br/gazettes` por código IBGE e palavras; a documentação pede ritmo baixo |

**Passos**

1. `packages/core/src/diarios/querido-diario.ts`: cliente com pausa e novas tentativas; busca por município e termos dos CNAEs mais "aviso de licitação".
2. Verificar a cobertura de cada município da região e registrar em `docs/diarios/levantamento.md`.
3. Leitor de formato `querido_diario` que entra no mesmo pipeline da T14; municípios com leitor próprio não são lidos duas vezes.
4. Opção de usar o Querido Diário fora da região só para equipamentos, se o volume justificar.

**Testes:** cliente com fixtures; município com leitor próprio é ignorado.

**Pronto quando:** municípios cobertos pelo Querido Diário e sem leitor próprio passam a gerar avisos no ranking.

---

## T29. Busca por semelhança

**Objetivo:** achar editais parecidos com os que você marcou "serve", mesmo com palavras diferentes.

| Contexto | |
| --- | --- |
| Depende de | T20 |
| Decisão antes | provedor de embeddings (a API do Claude não gera embeddings): provedor externo com chave ou modelo multilíngue local |
| Tabela nova | `edital_embedding`: edital_id, modelo, vetor (`vector(n)`), índice HNSW |

**Passos**

1. `packages/core/src/semelhanca/embeddings.ts`: interface com uma implementação para o provedor escolhido.
2. Embeddings só de editais que passaram pela coleta e têm objeto útil; custo registrado como as chamadas de IA.
3. Na triagem, edital que não passou nos termos mas é muito parecido com algum "serve" vai para a classificação, com motivo "parecido com edital X".
4. Painel: "editais parecidos" na tela do edital.

**Testes:** busca por vizinhos com vetores fictícios; limiar configurável.

**Pronto quando:** pelo menos alguns editais relevantes que os termos perdiam aparecem por semelhança, sem encher o topo de lixo.

---

## T30. Retificações, adiamentos e cancelamentos

**Objetivo:** perceber mudanças nos editais que importam e avisar.

| Contexto | |
| --- | --- |
| Depende de | T07, T14 |
| Tabela nova | `edital_versao`: edital_id, versao, campos_mudados (jsonb com antes e depois), detectado_em, fonte |

**Passos**

1. No upsert, quando `hash_conteudo` muda, gravar `edital_versao` com os campos que mudaram (datas, situação, valor, objeto).
2. Arquivos novos na lista de arquivos da contratação também contam como mudança (por exemplo, edital retificado).
3. Atos de retificação, adiamento e cancelamento lidos nos diários são vinculados ao edital original.
4. Alerta `mudanca` (novo modelo de WhatsApp) para editais marcados "serve", com o que mudou em uma linha.
5. Prazo novo recalcula o ranking e os alertas de prazo.

**Testes:** mudança de data gera versão e alerta; mudança irrelevante (campo fora da lista) não alerta.

**Pronto quando:** um adiamento real de um edital marcado chega no WhatsApp.

---

## Saída da fase 2

Você usou a ficha e a pasta para decidir e preparar as primeiras disputas. Registre a data em `progresso.md`.
