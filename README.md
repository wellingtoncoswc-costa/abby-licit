# Abby Licit

Sistema de busca de licitações e dispensas de órgãos públicos de todo o Brasil, com casamento por CNAE, ranking e alertas no Telegram. O plano está em `docs/plano/` e as regras de trabalho em `CLAUDE.md`; o andamento fica em `docs/plano/progresso.md`.

## Estrutura e comandos

```
apps/api  apps/worker  apps/web   aplicações (esqueletos até as tarefas T03, T07 e T04)
packages/core  packages/db        domínio puro e banco
spike/                            medição de volume e custo (abaixo)
infra/                            implantação (T21)
```

```bash
cp .env.example .env
npm install
docker compose -f docker-compose.dev.yml up -d   # postgres :5442, redis :6390, S3 :9100 (bucket abby-licit)
npm run typecheck && npm run lint && npm test
npm run dev                                      # api, worker e web
npm run coleta -- --de 2026-12-01 --ate 2026-12-07   # reprocessa um período do PNCP
```

## Spike: volume do PNCP e custo da IA

O script em `spike/` mede, antes de construir a coleta de verdade:

1. Quantas contratações o PNCP publica por dia nas modalidades 4 (concorrência eletrônica), 6 (pregão eletrônico), 8 (dispensa) e 12 (credenciamento), numa janela de 7 dias, por modalidade e por esfera.
2. Quantas estão com propostas em aberto hoje, sobretudo dispensas.
3. Quantas têm valor zero ou sigiloso e quantas têm objeto genérico.
4. Quantas passam no filtro por termos dos 5 CNAEs de exemplo do escopo, separando equipamentos e serviços remotos (Brasil todo) de serviços presenciais (região de Itabela).
5. Quantos tokens a classificação pela IA gasta por edital e quanto isso custa por dia e por mês com Claude Haiku 5.5, Claude Sonnet 5.5 e Claude Opus 5.5.
6. Com `--classificar`, a classificação real de uma amostra com o modelo menor e a comparação de 25 editais com o modelo maior.
7. O tempo da coleta completa e as páginas que a API recusou ou que falharam.

### Como rodar

Precisa de Node.js 22 ou mais novo.

```bash
npm install
npm run spike
```

O resultado fica em `dados/spike-<data>/`:

- `relatorio.md`: as tabelas de volume, filtro e custo.
- `resumo.json`: os mesmos números em JSON.
- `coleta.json`: tudo o que veio do PNCP, para rodar a análise de novo sem baixar outra vez (`npm run spike -- --entrada dados/spike-<data>/coleta.json`).

A API de consultas do PNCP é pública e não pede chave. A coleta de 7 dias nas quatro modalidades pode levar alguns minutos; o script faz uma pausa de 300 ms entre páginas e tenta de novo, com espera crescente, quando a API responde 429 ou 5xx.

### Tokens e custo

Sem credencial da API do Claude, o script estima os tokens pelo tamanho do texto (cerca de 3 caracteres por token em português) e avisa no relatório.

Com credencial, ele conta os tokens de entrada exatos pelo endpoint de contagem, que é gratuito:

```bash
ant auth login   # ou defina ANTHROPIC_API_KEY
npm run spike -- --entrada dados/spike-<data>/coleta.json
```

Para medir também os tokens de saída e comparar a qualidade dos modelos, rode com `--classificar`. Isso faz chamadas pagas: a amostra padrão de 300 editais com Claude Haiku 5.5 mais 25 com Claude Opus 5.5. Na comparação, o modelo maior usa o fallback do servidor (`fallbacks: "default"`): se ele recusar um pedido, a API refaz com outro modelo na mesma chamada.

```bash
npm run spike -- --entrada dados/spike-<data>/coleta.json --classificar
```

Os preços ficam em `spike/custo.ts`. Confira na [tabela de preços da Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) antes de definir o teto de custo.

### Opções

| Opção | Padrão | Para quê |
| --- | --- | --- |
| `--dias N` | 7 | Dias da janela de publicação |
| `--ate AAAA-MM-DD` | ontem | Último dia da janela |
| `--modalidades` | 4,6,8,12 | Códigos de modalidade do PNCP |
| `--tamanho-pagina N` | 50 | Registros por página (a API aceita no máximo 50) |
| `--saida DIR` | `dados/spike-<data>` | Pasta dos resultados |
| `--entrada ARQ` | | Reaproveita um `coleta.json` salvo |
| `--amostra N` | 300 | Editais usados para medir tokens |
| `--classificar` | desligado | Chamadas reais ao Claude (pagas) |
| `--comparar N` | 25 | Editais classificados também pelo modelo maior |
| `--cambio X` | | Mostra o custo mensal em reais com esse câmbio |
| `--sem-propostas` | | Pula a consulta de propostas em aberto |

### Limites conhecidos do spike

- As listas de termos em `spike/termos.ts` são um primeiro rascunho para medir volume. As definitivas saem dos CNAEs confirmados com o contador.
- A região de Itabela é uma lista provisória de municípios vizinhos em `spike/termos.ts`. A definitiva vem do raio em km, calculado pela tabela de coordenadas do IBGE na etapa de coleta.
- O CNAE de equipamento só casa quando o objeto é uma compra, ou não tem cara de serviço. Assim "manutenção de impressoras" não entra como equipamento no Brasil todo.
- Os campos da API seguem o manual da API de consultas, versão 1.0. Se a API devolver algo diferente, o relatório mostra a falha da página.

## Testes

```bash
npm test
npm run typecheck
```

Os testes usam contratações fictícias em `test/fixtures/` e um `fetch` falso, então rodam sem rede.
