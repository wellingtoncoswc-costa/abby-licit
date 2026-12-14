# Diário oficial de Itabela (BA)

Levantamento da T15, feito em 2026-12-14 com nove pedidos ao todo, de ritmo baixo e com `User-Agent: AbbyLicit/0.1`.

## Onde está

- O endereço que consta num aviso de pregão (`https://www.itabela.ba.gov.br/site/diariooficial`) não existe mais (404).
- A página inicial da prefeitura (`https://www.itabela.ba.gov.br/`) leva o menu "Diário Oficial" para **`https://diario.io.org.br/349`**.
- Quem publica é a plataforma "Imprensa Oficial do Município" (`diario.io.org.br`), com código 349 para Itabela. Não é um sistema da prefeitura. A prefeitura tem `robots.txt` inexistente (404).
- Licitações e editais também aparecem no portal de transparência: `https://transparencia.itabela.ba.gov.br/ba/itabela/licitacoes` e `/editais-licitacoes`. Examinados na opção 2 (ver abaixo).

## O que impede o leitor

`https://diario.io.org.br/robots.txt`:

```
User-agent: Googlebot        Disallow:
User-agent: Googlebot-Image  Disallow:
User-agent: Googlebot-News   Disallow:
User-agent: *                Disallow: /
```

Só os buscadores do Google podem ler o site; qualquer outro agente automatizado está vedado em todo o caminho. A T15, passo 2, manda **parar e registrar a pendência, sem contornar**. Por isso:

- não foi examinado como se chega às edições (lista, busca por data, API ou feed);
- não foi verificado se os PDFs têm texto;
- não há fixtures, formato nem leitor, e Itabela não entrou no seed.

O único pedido à página `https://diario.io.org.br/349` foi feito antes de ler o `robots.txt` (os dois saíram no mesmo comando). Nada dela foi guardado no repositório, e nenhum outro pedido foi feito a esse host.

## Portal de transparência (opção 2)

`https://transparencia.itabela.ba.gov.br/` é uma aplicação Angular da mesma plataforma (`io.org.br`):

- `/robots.txt` não existe (o servidor devolve o HTML do portal), então não há vedação por esse arquivo.
- As listas de licitações não vêm em HTML: o script da página (`main.*.js`) as busca na API `https://sai2.io.org.br/v3/`, com token OAuth (`https://sai2.io.org.br/oauth/token`) e uma chave de reCAPTCHA embutida.
- Não foram encontrados termos de uso nem documentação da API.

Token e reCAPTCHA são verificação contra robôs, e a T15 manda parar nesse caso. Não foi feito nenhum pedido à API `sai2.io.org.br` (só o HTML e o script do portal, que são públicos), e não se tentou obter o token. Um leitor por esse caminho só vale com autorização da plataforma, como na opção 1.

## Caminhos possíveis (decisão do Wellington)

1. **Pedir autorização** à plataforma (ou à Prefeitura de Itabela, que contrata o serviço) para leitura automática pelo `AbbyLicit`, de preferência por API, feed ou um acesso combinado. Com a liberação por escrito, a T15 segue para o levantamento de como chegar às edições.
2. **Usar o PNCP e o portal de transparência.** As licitações de Itabela já entram pelo PNCP (T07). Esta opção foi examinada e também está parada (próxima seção).
3. **Conferir o diário à mão**, sem leitor, e pagar o custo de não ter os avisos que só saem no diário.

A T14 já deixa a base pronta; um leitor entra em `packages/core/src/diarios/formatos/` e é registrado com `registrarLeitor`.
