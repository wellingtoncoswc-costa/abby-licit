# Diário oficial de Itabela (BA)

Levantamento da T15, feito em 2026-12-14 com cinco pedidos ao todo, de ritmo baixo e com `User-Agent: AbbyLicit/0.1`.

## Onde está

- O endereço que consta num aviso de pregão (`https://www.itabela.ba.gov.br/site/diariooficial`) não existe mais (404).
- A página inicial da prefeitura (`https://www.itabela.ba.gov.br/`) leva o menu "Diário Oficial" para **`https://diario.io.org.br/349`**.
- Quem publica é a plataforma "Imprensa Oficial do Município" (`diario.io.org.br`), com código 349 para Itabela. Não é um sistema da prefeitura. A prefeitura tem `robots.txt` inexistente (404).
- Licitações e editais também aparecem no portal de transparência: `https://transparencia.itabela.ba.gov.br/ba/itabela/licitacoes` e `/editais-licitacoes`. Não foram examinados (ver abaixo).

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

## Caminhos possíveis (decisão do Wellington)

1. **Pedir autorização** à plataforma (ou à Prefeitura de Itabela, que contrata o serviço) para leitura automática pelo `AbbyLicit`, de preferência por API, feed ou um acesso combinado. Com a liberação por escrito, a T15 segue para o levantamento de como chegar às edições.
2. **Usar o PNCP e o portal de transparência.** As licitações de Itabela já entram pelo PNCP (T07). O portal de transparência de Itabela pode ter licitações que o PNCP não tem; é preciso ler os termos e o `robots.txt` dele antes de qualquer leitor.
3. **Conferir o diário à mão**, sem leitor, e pagar o custo de não ter os avisos que só saem no diário.

A T14 já deixa a base pronta; um leitor entra em `packages/core/src/diarios/formatos/` e é registrado com `registrarLeitor`.
