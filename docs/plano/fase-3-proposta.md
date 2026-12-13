# Fase 3: Proposta

A fase 3 monta a proposta de preço no modelo do edital e o pacote de habilitação, com fornecedores e cotações para equipamentos. O sistema entrega arquivos prontos para você revisar, assinar e enviar no portal; ele não preenche o portal, não envia e não dá lances.

Regras de preço e imposto variam com o regime tributário da empresa. Alíquotas e percentuais são configuração, preenchidos com o contador, nunca fixos no código.

---

## T31. Itens da proposta

**Objetivo:** montar a lista de itens e lotes que você vai disputar.

| Contexto | |
| --- | --- |
| Depende de | fase 2 |
| Tabelas novas | `proposta` (id, empresa_id, edital_id, situacao, validade_dias, observacoes), `proposta_item` (id, proposta_id, edital_item_id, lote, descricao, unidade, quantidade, preco_referencia, disputar, custo, margem, preco_final, marca, modelo, preco_minimo_lance) |

**Passos**

1. Itens vêm do PNCP (`edital_item`); quando o PNCP não traz itens ou traz incompletos, a IA extrai a planilha do anexo do edital, com página.
2. Agrupamento por lote quando o critério é por lote ou global.
3. Painel: tela Proposta com a planilha, marcação de quais itens disputar e alerta de lote misto.

**Testes:** junção de itens do PNCP com os extraídos; agrupamento por lote.

**Pronto quando:** a planilha de um edital real bate com o edital.

---

## T32. Cálculo de preço

**Objetivo:** preço por item a partir de custo, impostos e margem, com avisos.

| Contexto | |
| --- | --- |
| Depende de | T31 |

**Passos**

1. `packages/core/src/proposta/preco.ts`: preço = custo + impostos configurados + margem; arredondamento configurável.
2. Avisos: preço acima do valor de referência; preço abaixo de um piso configurável que pode parecer inexequível.
3. Preço mínimo de lance por item, guardado só como referência para a sessão.
4. Totais por lote e global.

**Testes:** tabela de casos de cálculo; avisos de acima e abaixo.

**Pronto quando:** os preços de uma proposta conferem com uma planilha feita à mão.

---

## T33. Fornecedores

**Objetivo:** cadastro dos distribuidores de equipamentos.

| Contexto | |
| --- | --- |
| Depende de | fase 1 |
| Tabela nova | `fornecedor`: id, empresa_id, nome, cnpj, contato, email, whatsapp, prazo_entrega_dias, regioes, categorias, observacoes |

**Passos:** CRUD na API, tela no painel, sugestão de fornecedores por categoria do item.

**Testes:** CRUD e filtro por categoria.

**Pronto quando:** seus fornecedores estão cadastrados com categorias.

---

## T34. Pedido de cotação

**Objetivo:** rascunho de pedido de cotação com especificação e quantidade, para você enviar.

| Contexto | |
| --- | --- |
| Depende de | T31, T33 |

**Passos**

1. Texto do pedido por fornecedor, com os itens de equipamento, especificação resumida, quantidade, prazo de entrega pedido e cidade de entrega.
2. Botões copiar texto e abrir no WhatsApp ou e-mail do seu aparelho. O sistema não envia sozinho.
3. Registro de para quem e quando foi pedido.

**Testes:** montagem do texto com dois itens.

**Pronto quando:** você copia e envia um pedido real em poucos toques.

---

## T35. Registro das cotações

**Objetivo:** a IA lê a resposta do fornecedor e confere com a especificação.

| Contexto | |
| --- | --- |
| Depende de | T34, T10 |
| Tabelas novas | `cotacao` (id, fornecedor_id, proposta_id, recebida_em, validade, arquivo), `cotacao_item` (id, cotacao_id, proposta_item_id, marca, modelo, preco, prazo_entrega, atende_especificacao, observacao, pagina) |

**Passos**

1. Upload de PDF ou planilha; planilha lida direto, PDF pela IA, com página.
2. Comparação item a item com a especificação do edital: atende, não atende ou incerto, com motivo.
3. Aviso quando a cotação vence antes da data da disputa.
4. Escolha da melhor cotação por item, que preenche custo, marca e modelo da proposta.

**Testes:** extração de planilha fictícia; aviso de validade.

**Pronto quando:** uma cotação real vira custo, marca e modelo na proposta.

---

## T36. Preço de equipamentos com frete, imposto e garantia

**Objetivo:** o preço final de equipamento considera entrega e garantia em outro estado.

| Contexto | |
| --- | --- |
| Depende de | T32, T35 |

**Passos**

1. Frete: tabela configurável por faixa de distância e peso, ou valor de cotação de transportadora informado.
2. Imposto da venda interestadual: alíquotas por UF configuráveis, preenchidas com o contador.
3. Reserva para garantia por item, em percentual configurável, maior quando o órgão está longe.
4. Prazo de entrega curto em estado distante gera aviso de risco de multa.
5. Ata de registro de preços gera aviso de obrigação pelo preço durante a vigência.

**Testes:** cálculo com frete e imposto; avisos.

**Pronto quando:** o preço de um item de equipamento mostra cada parcela somada.

---

## T37. Geração da proposta

**Objetivo:** proposta de preço no modelo do edital ou no modelo padrão.

| Contexto | |
| --- | --- |
| Depende de | T27 (geração de DOCX e PDF), T32 |

**Passos**

1. Quando o edital traz anexo de proposta em DOCX, a IA mapeia os campos do anexo para os dados da proposta e o sistema preenche; quando o anexo é PDF ou não existe, usa o modelo padrão da empresa.
2. Campos: dados da empresa, itens com marca, modelo, garantia e preço, validade da proposta, prazos e condições pedidas no edital.
3. Ficha técnica do produto anexada quando o edital pede (arquivo subido na cotação ou no item).
4. Saída em DOCX editável e PDF.

**Testes:** preenchimento do modelo padrão; total da proposta igual ao da planilha.

**Pronto quando:** a proposta de um edital real sai pronta para revisar e assinar.

---

## T38. Pacote de habilitação

**Objetivo:** juntar proposta, declarações e documentos na ordem do edital.

| Contexto | |
| --- | --- |
| Depende de | T26, T27, T37 |

**Passos**

1. Ordem tirada da ficha completa; quando o edital não define, ordem padrão por grupo.
2. Junção com pdf-lib num PDF único e também arquivos separados com nomes claros (`01-proposta.pdf`, `02-contrato-social.pdf`), num ZIP.
3. Checklist final: o que falta, o que vence antes da disputa, itens sem preço.
4. Para pregão eletrônico, tela "valores para o portal" com os preços por item prontos para copiar.

**Testes:** ordem e nomes dos arquivos; checklist com falta.

**Pronto quando:** você baixa o pacote de um edital real e envia no portal sem montar nada à mão.

---

## T39. Base de preços e histórico homologado

**Objetivo:** usar seus preços e os preços homologados de editais parecidos como referência.

| Contexto | |
| --- | --- |
| Depende de | T35, T29 |
| Tabela nova | `preco_homologado`: id, edital_id, item_numero, descricao, quantidade, valor_unitario, fornecedor_vencedor, data_resultado |

**Passos**

1. Confirmar no manual de integração do PNCP os endpoints de resultado de itens e registrar em `decisoes.md`.
2. Job que coleta resultados de editais parecidos com os que você disputa (por semelhança e por termos).
3. Na tela de preço, faixa de preços homologados e suas cotações anteriores para itens parecidos.
4. Critério opcional "chance de ganhar" no ranking, com peso zero até você ligar.

**Testes:** coleta com fixtures; faixa de preço com outliers removidos.

**Pronto quando:** a tela de preço mostra referências reais para itens de informática comuns.

---

## T40. Apoio à sessão e rascunhos

**Objetivo:** apoio para a sessão de lances e rascunhos de esclarecimento e impugnação.

| Contexto | |
| --- | --- |
| Depende de | T32, T25 |

**Passos**

1. Tela "sessão" com o preço mínimo por item e o preço atual, para consulta durante os lances no portal. Nada é enviado ao portal.
2. Rascunho de pedido de esclarecimento ou de impugnação pela IA a partir dos riscos da ficha, com citação das páginas; o texto fica para você revisar, decidir e protocolar.
3. Registro do resultado da disputa (ganhou, perdeu, preço vencedor), que alimenta a base de preços.

**Testes:** registro de resultado atualiza a base.

**Pronto quando:** você usa a tela na primeira sessão e registra o resultado.

---

## Saída da fase 3

A empresa disputou algumas licitações usando o sistema. Registre a data em `progresso.md`.
