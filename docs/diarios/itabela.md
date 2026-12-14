# Itabela (BA): de onde vêm as licitações

Levantamento da T15, feito em 2026-12-14 com chamadas reais e em ritmo baixo. Itabela: IBGE `2914653`, CNPJ `16.234.429/0001-83`.

## Resumo

- O diário oficial de Itabela fica em `https://diario.io.org.br/349`. O `robots.txt` desse site **proíbe robôs**, então não se raspa o diário (passo 2 da T15).
- A prefeitura usa o Portal da Transparência da IMAP (`https://transparencia.itabela.ba.gov.br`). A página de dados abertos desse portal oferece uma **API REST pública**, sem login nem chave, e diz que ela existe para "consulta direta aos dados sem precisar navegar pelo site ou utilizar robôs". É por ela que o Abby Licit deve ler Itabela.
- Essa API não traz edições do diário: traz as **licitações, editais e contratações diretas já estruturadas** (número, modalidade, objeto, data da sessão, situação). Não é preciso baixar PDF nem recortar atos com IA para saber que uma licitação nova saiu.
- Nome do formato proposto: `imap-transparencia`.
- Código do órgão de Itabela na API: **`1686`** (informado na página de dados abertos do portal).

## A API

| Item | Valor |
| --- | --- |
| Documentação | `https://api.imap.org.br/swagger/index.html` |
| Especificação | `https://api.imap.org.br/swagger/v1/swagger.json` (OpenAPI 3.0.1) |
| URL base | `https://api.imap.org.br` (a especificação diz `https://api.imap.org.br:80`, mas o HTTPS na porta 443 é o que responde) |
| Autenticação | nenhuma (a especificação não tem `securitySchemes`) |
| Métodos | só `GET`, 32 caminhos |
| Parâmetro principal | `cod_orgao_org` (inteiro, query). Sem ele a resposta é `[]` |
| Paginação | **não tem**: cada chamada devolve a lista inteira do órgão |
| Filtro por data | **não tem**: filtrar no cliente |
| Formato | JSON (a especificação também lista `text/plain` e `text/json`) |
| Limite | o portal avisa que há "restrição quanto ao número de requisições por minuto", sem dizer o número |

### Endpoints que interessam

#### `GET /api/Licitacoes?cod_orgao_org=1686`

Licitações (pregão, concorrência, credenciamento, chamada pública etc.). Cerca de 360 KB por chamada.

Campos da especificação: `bit_situacao_lic`, `des_nome_org`, `numeroLicitacao`, `numeroProcesso`, `dataLicitacao`, `dataAssinatura`, `objeto`, `bit_covid19_lic`, `tabela`, `detalhes`, `modalidade`, `status`, `cod_contrato_cot`, `dataContratacao`, `dat_ini_lic`, `dat_fim_lic`, `des_local_execucao_lic`, `bit_siama_lic`, `data_inicio`, `data_fim`, `arquivo` (objeto `Midia`).

O que se viu na resposta real:

- `detalhes`: id numérico da licitação no portal, em texto (ex.: `"174183"`). É a chave para deduplicar.
- `dat_ini_lic`: quando a licitação foi cadastrada no portal (sem fuso). É a data que diz se a licitação é nova.
- `dataLicitacao`: data e hora da sessão.
- `modalidade`: Pregão Presencial, Pregão Eletrônico, Concorrência, Tomada de Preço, Chamada Pública, Convite, Credenciamento.
- `status`: "Em Andamento" ou "Finalizado".
- `des_nome_org` veio nulo; `tabela` veio 2.
- **Ordem**: primeiro as linhas com `dataAssinatura` nula, em ordem de cadastro (de 2020 até a mais nova); depois as linhas com contrato assinado, ordenadas por `dataAssinatura`.
- **Repetição**: uma licitação aparece uma vez por contrato assinado, com o mesmo `detalhes` e `dataAssinatura` diferente. Deduplicar por `detalhes`.
- `arquivo.des_url_arquivo_mid`: nas linhas antigas vem como `ftp://storage.io.org.br/documentosSai/<uuid>.pdf` (FTP, não HTTPS); nas recentes vem vazio.
- Objetos que começam com `[LICITANET]` indicam que a disputa acontece na plataforma Licitanet.

Linhas mais recentes em 2026-12-14 (sem contrato ainda):

| `numeroLicitacao` | `detalhes` | `dat_ini_lic` | `dataLicitacao` |
| --- | --- | --- | --- |
| 007/2026 (Concorrência, `[LICITANET]` reforma de praça e quadra) | 174183 | 2026-11-26T10:23:55.267 | 2026-12-10T09:00:00 |
| 06/2026 | 173783 | 2026-11-17 | |
| PPSRP10/2026 (Pregão Presencial, materiais gráficos) | 173726 | 2026-11-16T10:48:55.49 | 2026-12-01T08:30:00 |
| 006 (Concorrência) | 172039 | 2026-10-08T08:53:20.01 | 2026-10-26 |

#### `GET /api/ContratacaoDireta?cod_orgao_org=1686`

Dispensas e inexigibilidades, **da mais nova para a mais antiga** por `dataLicitacao`. Cerca de 140 KB por chamada. Campos: `numeroLicitacao`, `numeroProcesso`, `dataLicitacao`, `objeto`, `bit_covid19_lic`, `tabela`, `detalhes`, `modalidade` ("Dispensa" ou "Inexigibilidade"), `status`. Não traz data de cadastro nem arquivo.

Há dois tipos de linha para o mesmo processo:

- `tabela: 2`: `detalhes` numérico, objeto completo. É esta que se usa.
- `tabela: 4`: `detalhes` igual ao número do processo (ex.: `"DISP011/2026"`), `numeroLicitacao` vazio e objeto curto. Parece um resumo vindo de outro cadastro; descartar quando houver a linha `tabela: 2` do mesmo processo.

Trecho real (dados públicos), as duas primeiras linhas da resposta de 2026-12-14:

```json
[
  {
    "numeroLicitacao": "DISP019/2026",
    "numeroProcesso": "DISP019/2026",
    "dataLicitacao": "2026-12-10T00:00:00",
    "objeto": "CONTRATAÇÃO DE EMPRESA ESPECIALIZADA PARA FORNECIMENTO DE PRODUTOS DE PANIFICAÇÃO E CONFEITARIA DESTINADOS ÀS DIVERSAS SECRETARIAS DO MUNICÍPIO DE ITABELA. ",
    "bit_covid19_lic": false,
    "tabela": 2,
    "detalhes": "175465",
    "modalidade": "Dispensa",
    "status": "Finalizado"
  },
  {
    "numeroLicitacao": "",
    "numeroProcesso": "DISP011/2026",
    "dataLicitacao": "2026-11-06T00:00:00",
    "objeto": "FORNECIMENTO DE MATERIAIS PARA PREMIAÇÕES E BRINDES",
    "bit_covid19_lic": false,
    "tabela": 4,
    "detalhes": "DISP011/2026",
    "modalidade": "Dispensa",
    "status": "Finalizado"
  }
]
```

Essas e mais duas linhas reais estão em `packages/core/test/__fixtures__/imap/contratacao-direta.json`.

Atenção: as dispensas de Itabela aparecem aqui já com a data da contratação, muitas vezes já "Finalizado". Para a empresa, só servem as que ainda estão "Em Andamento" (ex.: DISP017/2026, videomonitoramento e alarme nas escolas, 2026-11-04).

#### `GET /api/Editais?cod_orgao_org=1686`

Arquivos de edital, **do mais novo para o mais antigo** (`licitacaoArquivo.id` decrescente). Cerca de 266 KB. Cada item traz:

- `licitacao`: `des_numero_edital_lic`, `des_ano_numero_licitacao_lic`, `num_processo_administrativo_lic`, `num_processo_licitatorio_lic`, `des_objeto_lic`.
- `tipoEditalLicitacao.des_tipo_edital_licitacao_tel` (ex.: EDITAL).
- `modalidadeLicitacao.des_modalidade_mod`.
- `midia`: `_des_nome_arquivo_mid` com o nome do arquivo guardado (`<uuid>.pdf` ou `<uuid>.zip`) e `des_alt_arquivo_mid` com o nome original (ex.: `EDITAL PP009-2026 IMPRESSORAS.pdf`). `des_url_arquivo_mid` vem **nulo**.
- `licitacaoArquivo.id`.

Não traz data. Os mais novos em 2026-12-14: 007/2026 (id 669737, arquivo .zip), 06/2026 (667864), PPSRP10/2026 (667683), 006 (658899), PP09/2026 (656778, .pdf).

### Outros caminhos da API

`/api/Contrato`, `/api/AtosAdministrativos`, `/api/Decretos`, `/api/Leis`, `/api/Portarias` e outros dados do portal. Não são necessários para achar licitações.

## Implementação (T15)

- Coletor: `packages/core/src/diarios/formatos/imap-transparencia.ts` (`criarColetorImap`), registrado no worker. O job `diario` o executa de hora em hora, com `fonte_diario.formato = "imap-transparencia"` e `codigo_orgao = "1686"` (já no seed de exemplo).
- Fixtures fictícias no formato real: `packages/core/test/__fixtures__/imap/licitacoes.json`; as linhas reais de dispensas estão em `contratacao-direta.json`.
- Lê só licitações "Em Andamento" cadastradas há até 90 dias ou com sessão futura, e contratações diretas "Em Andamento" (`tabela: 2`). Datas sem fuso são lidas como horário de Bahia (UTC-3), o que mantém `dataLicitacao` coerente com o portal; o fuso real da API continua não confirmado.

## Do edital ao PDF

- A página `https://transparencia.itabela.ba.gov.br/editais-licitacoes` lista os mesmos editais, com data de publicação, e tem botões "Visualizar" (PDF) e "Baixar" (zip). A tabela diz "Última atualização: 26/11/2026 às 10:23:55", o mesmo horário do `dat_ini_lic` da 007/2026.
- O edital do PP09/2026 aberto pelo "Visualizar" tem 36 páginas **com camada de texto** (dá para usar `pdftotext`).
- **Não confirmado**: o endereço HTTPS de download do arquivo. Os botões não expõem um link, a API não monta a URL e o FTP das linhas antigas não foi testado. Não montar endereço por palpite: se a ficha (T13) precisar do PDF de Itabela, descobrir a URL com as ferramentas de desenvolvedor do navegador, registrar em `docs/plano/decisoes.md` e só então implementar, com lista de hosts permitidos como em `baixarArquivo`.

## Como ler no Abby Licit

1. Uma chamada a `Licitacoes` e outra a `ContratacaoDireta` por rodada, com pausa de alguns segundos entre elas e user-agent que identifique o Abby Licit. De hora em hora basta (o portal é atualizado no cadastro, e cada chamada já traz tudo). Sem paralelismo.
2. Nova tentativa com espera crescente em 429 e 5xx, timeout por requisição, como no PNCP.
3. `Licitacoes`: deduplicar por `detalhes`; novo é o `detalhes` que ainda não existe no banco. Guardar `dat_ini_lic` como horário de Brasília (como as datas do PNCP; o fuso não é informado).
4. `ContratacaoDireta`: usar só `tabela: 2`; `detalhes` como chave.
5. O objeto já vem pronto: o edital entra na triagem e no ranking direto, sem recorte de ato nem IA de leitura de diário.
6. Muitos desses processos também devem estar no PNCP (a Lei 14.133 obriga). Passar pelo vínculo da T14 (`vincular.ts`) para não mostrar duas vezes. **Não conferido** quantos estão no PNCP.

## O que não foi confirmado

- Quantas requisições por minuto a API aceita e qual erro devolve ao passar do limite.
- O endereço de download dos PDFs e zips.
- O fuso de `dat_ini_lic` e `dataLicitacao`.
- Se as licitações de Itabela também saem no PNCP, e com que atraso.
- Que outras cidades próximas usam a IMAP (cada uma teria seu `cod_orgao_org`, que aparece na página "Dados abertos" do portal de transparência dela). Útil para a T16.
- Os termos de uso da API: não há página de termos; a página de dados abertos convida ao uso da API.
