# Fase 4: Produto (opcional)

A fase 4 só começa se aparecer um nicho que pague pelo sistema. Ela transforma a ferramenta de uso próprio em produto para várias empresas. O banco já nasce com a entidade `empresa`, então a maior parte é isolamento, cobrança e cadastro.

Antes de começar, decida com o Wellington o nicho, o preço e quem atende os clientes. Este arquivo descreve as tarefas em alto nível; detalhe cada uma no formato da fase 1 antes de implementar.

| Tarefa | O que entrega | Pronto quando |
| --- | --- | --- |
| T41. Usuários e convites | Vários usuários por empresa, convite por e-mail, papéis `dono` e `membro`, recuperação de senha | Duas pessoas usam a mesma empresa com papéis diferentes |
| T42. Isolamento por empresa | Row Level Security no Postgres para as tabelas da empresa, além do filtro da aplicação; testes que tentam ler dados de outra empresa por cada rota | Nenhum teste consegue ler dados de outra empresa |
| T43. Planos e limites | Tabela `plano` e `assinatura`; limites por plano (empresas, usuários, fichas completas por mês, custo de IA por mês); bloqueio suave com aviso | Uma empresa no limite recebe aviso e o custo de IA não passa do plano |
| T44. Cobrança | Integração com um gateway com Pix e boleto, webhooks de pagamento, faturas, suspensão por atraso | Uma assinatura de teste é paga e renovada no ambiente de homologação do gateway |
| T45. Cadastro de empresa nova | Assistente de cadastro: CNPJ, CNAEs, sugestão de termos iniciais pela IA, região, alertas | Uma empresa nova fica pronta para a primeira coleta sem ajuda |
| T46. Cobertura de outras regiões | Leitores de diários e Querido Diário para as regiões dos clientes; tela de pedido de cobertura de cidade | Um cliente fora da Bahia recebe avisos dos diários da sua região |
| T47. Privacidade e canal de alerta por empresa | Termos de uso e política de privacidade, exportar e apagar dados da empresa, registro de acessos; alertas no Telegram com um bot (ou grupo) de cada cliente, ou por e-mail | A política está publicada, a exclusão de uma empresa apaga seus dados, e cada empresa recebe alertas no próprio canal |

Pontos de atenção:

- Os termos de uso de agregadores pagos costumam proibir revenda; a fase 4 continua só com fontes públicas.
- O canal de alerta de cada cliente não pode ser o chat do Telegram da Vips Fibra. Cada cliente precisa de bot e chat próprios ou alerta por e-mail.
- Custo de IA por cliente precisa caber no preço do plano: use os registros de `chamada_ia` da fase 1 a 3 para calcular antes de definir preços.
