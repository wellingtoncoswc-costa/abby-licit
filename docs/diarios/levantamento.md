# Levantamento dos diários e portais das cidades da região (T16)

Feito em 2026-12-14 sobre as 196 cidades de [`cidades-regiao.csv`](cidades-regiao.csv). O resultado por cidade, com a situação e o motivo, está em [`levantamento.csv`](levantamento.csv); a medição do PNCP, em [`cobertura-pncp.csv`](cobertura-pncp.csv).

## Como se chegou aqui

Abrir 196 sites de prefeitura não diz quais leitores valem a pena. O critério da T16 ("cidades que já publicam no PNCP com regularidade podem não precisar de leitor") pode ser medido, então se mediu:

1. **Cobertura do PNCP por cidade.** Para cada cidade, quantas contratações (pregão eletrônico, concorrência eletrônica, dispensa e credenciamento) o PNCP tem com publicação nos últimos 90 dias, filtrando por `codigoMunicipioIbge`. Uma chamada por cidade e modalidade, em fila, com pausa de 2,5 s e nova tentativa em 429. Comando: `npm run cobertura-pncp` (leva cerca de 35 minutos; aceita `--dias` e `--ate-km`).
2. **Só quem tem PNCP fraco (menos de 5 em 90 dias) e está a até 200 km** foi levantado a fundo: 19 cidades. Para elas se procurou o portal da prefeitura.
3. **Portal da IMAP**: a Itabela é lida pela API da IMAP (T15), e o portal dela é reconhecível pela página inicial (`sai-transparencia` no HTML). Para cada candidata, conferiu-se por DNS se existe `transparencia.<cidade>.<uf>.gov.br` e, existindo, fez-se **uma** requisição à página inicial.

Nenhum site foi raspado: só DNS, a página inicial dos portais da IMAP e os `robots.txt` das plataformas.

## Resultado

| Situação | Cidades | O que significa |
| --- | --- | --- |
| `pncp-regular` | 151 | 5 ou mais contratações no PNCP em 90 dias. O PNCP já cobre; sem leitor por ora |
| `fora-do-alcance` | 26 | PNCP fraco ou ausente, mas a mais de 200 km (e do raio padrão de 150 km): sem leitor |
| `imap-falta-codigo` | 6 | Portal da IMAP: o leitor `imap-transparencia` (T15) serve; falta o `cod_orgao_org` |
| `portal-sem-resposta` | 1 | Tem portal no DNS mas não respondeu; repetir |
| `plataforma-a-levantar` | 12 | PNCP fraco, até 200 km, diário ainda não localizado |

Por estado, as cidades com alguma contratação no PNCP nos últimos 90 dias: **BA 65 de 70, ES 31 de 32, MG 84 de 94** (180 de 196, ou 92%). Nenhuma das 16 cidades até 100 km está sem PNCP.

O PNCP mede só o que foi publicado lá: é um piso, e o diário pode ter mais (dispensas, processos da lei antiga). Exemplo: Buerarema teve 9 pregões eletrônicos no PNCP em 2026, mas os avisos de pregão 11 a 15/2026, de setembro e outubro, que os agregadores mostram, não estão no PNCP nos últimos 90 dias. É o caso em que um leitor acrescenta algo.

## Plataformas

| Plataforma | Cidades da lista | Situação |
| --- | --- | --- |
| **IMAP** (`transparencia.<cidade>.ba.gov.br`, API `api.imap.org.br`) | Itabela (feita na T15) e 6 candidatas | A API pública convida ao uso (`docs/diarios/itabela.md`). Formato `imap-transparencia` já implementado. O site do diário da IMAP (`diario.io.org.br`) proíbe robôs e **não** é lido |
| **Diário dos Municípios Mineiros (AMM)** | provavelmente as 8 candidatas de Minas e a maioria das 94 | Notícias de 2025 falam em 834 dos 853 municípios usando. `diariomunicipal.com.br` **recusa conexão desta máquina** (reset de TLS e timeout), então o `robots.txt` e os termos não foram lidos. Nada a implementar antes disso |
| **DIO/ES** (Imprensa Oficial do ES, que assumiu o DOM capixaba) | as 32 cidades do ES, mas só 1 está sem PNCP | `ioes.dio.es.gov.br` não tem `robots.txt` (404). Não se confirmou o endereço do DOM dos municípios. Sem urgência: 31 das 32 já têm PNCP, e a mais próxima fica a mais de 150 km |
| Portais próprios | Itagimirim (`licitacao.itagimirim.ba.gov.br`, com Licitanet), Buerarema (`buerarema.ba.gov.br`) | Só indícios, vindos de avisos de licitação; não foram abertos |

## As 19 cidades candidatas (PNCP fraco, até 200 km)

| Cidade | km | PNCP | Situação |
| --- | --- | --- | --- |
| Itagimirim BA | 55 | 3 | plataforma a levantar (portal próprio de licitações, indício) |
| Itapebi BA | 69 | 4 | IMAP, falta código |
| Vereda BA | 92 | 4 | plataforma a levantar |
| Itanhém BA | 105 | 2 | plataforma a levantar |
| Rio do Prado MG | 108 | 3 | plataforma a levantar (provável AMM) |
| Mascote BA | 117 | 0 | portal no DNS sem resposta |
| Bertópolis MG | 121 | 1 | plataforma a levantar (provável AMM) |
| Pau Brasil BA | 124 | 3 | IMAP, falta código |
| Santa Helena de Minas MG | 127 | 3 | plataforma a levantar (provável AMM) |
| Umburatiba MG | 132 | 1 | plataforma a levantar (provável AMM) |
| Machacalis MG | 136 | 1 | plataforma a levantar (provável AMM) |
| Fronteira dos Vales MG | 149 | 0 | plataforma a levantar (provável AMM) |
| Serra dos Aimorés MG | 153 | 3 | plataforma a levantar (provável AMM) |
| Itaju do Colônia BA | 161 | 2 | IMAP, falta código |
| São José da Vitória BA | 168 | 3 | IMAP, falta código |
| Firmino Alves BA | 181 | 2 | IMAP, falta código |
| Buerarema BA | 182 | 0 | plataforma a levantar (portal próprio, indício) |
| Floresta Azul BA | 190 | 1 | IMAP, falta código |
| Novo Oriente de Minas MG | 199 | 3 | plataforma a levantar (provável AMM) |

## O que fazer em seguida

1. **Cadastrar as 6 cidades da IMAP.** Não precisa de código novo: Configurações > Diários já aceita o formato `imap-transparencia` e o código do órgão. O código aparece na página "Dados abertos" de cada portal (`https://transparencia.<cidade>.ba.gov.br`); a página é montada no navegador, por isso não foi lido daqui. Quem tem o código é quem abre a página.
2. **Mascote**: repetir a conferência do portal (o DNS existe, mas não houve resposta).
3. **AMM-MG**: conferir o `robots.txt` e os termos de `diariomunicipal.com.br` de uma rede que consiga abri-lo. Se permitir, é o formato com mais cidades por leitor (8 candidatas e muitas outras de Minas). Se proibir, registrar o motivo aqui, como na Itabela.
4. **Itagimirim, Vereda, Itanhém e Buerarema** (Bahia): achar o diário ou o portal de licitações de cada uma, ver o `robots.txt` e os termos antes de qualquer leitor.
5. Refazer a medição do PNCP de vez em quando (`npm run cobertura-pncp`); uma cidade que passe a publicar pouco entra na lista de candidatas.

Regra mantida da T15: se o site proíbe robôs (`robots.txt`) ou tem verificação contra robôs (token, reCAPTCHA), não há leitor.
