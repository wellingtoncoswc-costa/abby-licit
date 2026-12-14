# Identidade visual do Abby Licit

O Abby Licit usa **a mesma logomarca e o mesmo visual da família Abby**. A referência é o **abby-map**, que tem o guia oficial da marca (ADR 0050), o mesmo já aplicado no abby-cash e no site abbysystems.com.br. Este documento é autossuficiente: não é preciso ter outro repositório da família na máquina para aplicar a identidade.

- Logomarca, conceito, cores, wordmark e receita dos ícones: `docs/design/logomarca.md` (cópia fiel do guia do abby-map).
- Arquivos prontos: `docs/design/marca/marca.svg` (vetor), `docs/design/marca/favicon.png` (256 px) e `docs/design/marca/use-tema.ts.txt` (hook de tema da família, para copiar como `.ts`).
- Telas, componentes e estados: `docs/design/telas.md`.
- Protótipo estático da tela Editais, claro e escuro: `docs/design/prototipo/editais.html` (abre direto no navegador; serve de referência visual, não é código do app).

> O abby-chat ainda usa o visual antigo (azul-marinho escuro, ícone de raio, "ISP Suite") e **não** é referência.

## Regras

1. **A logomarca é a mesma da família:** o "a" de traço contínuo com o ponto de luz. Não crie uma variante "de licitação" (martelo, balança, documento, lupa). O que diferencia o produto é o **nome do produto ao lado do wordmark**, não o desenho.
2. **Wordmark:** `abby` em minúsculas, Onest 600, `tracking-tight`. O nome do produto aparece como rótulo secundário: `licit`, em minúsculas, peso 500 e cor `text-muted-foreground`, na mesma linha (`abby licit`). É o mesmo padrão do `abby cash`.
3. **Tema claro por padrão**, escuro opcional pela classe `.dark` no `<html>`, guardado em `localStorage` na chave `abby-tema` (mesma chave da família), aplicado antes da primeira pintura pelo script `TEMA_BOOT`.
4. **Só tokens.** Telas usam `bg-background`, `text-foreground`, `bg-primary`, `text-warning` etc. Nunca hex fixo em componente. As únicas cores fixas ficam nos arquivos da marca e no manifest.
5. **Fonte Onest** (400/500/600/700) e **JetBrains Mono** (400/500), via Google Fonts. Valores em reais, notas, datas e números de edital usam `tabular-nums`; números de controle do PNCP e CNPJs usam `font-mono`.
6. **Componentes:** Tailwind CSS 4, shadcn/ui estilo `new-york`, ícones `lucide-react`, raio `0.625rem`. Gráficos com Recharts usando `chart-1` a `chart-5`.
7. **Um destaque por tela.** A cor Luz (`accent`) é o "ponto de luz" da marca: aparece só no que é novo ou merece o olho primeiro (o ponto de "novo hoje" na lista de editais e o progresso de metas). Nunca como cor de texto e nunca em área grande.
8. **Idioma e formato:** textos em português do Brasil. Datas em `dd/mm/aaaa` e horas em 24 h, no fuso `America/Bahia`. Valores como `R$ 12.345,67` (`Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`).

## Paleta

| Nome | Hex | oklch | Papel |
|---|---|---|---|
| Vidro | `#0E6B5C` | `oklch(0.47 0.075 175)` | Cor da marca: logo, botões, links, `primary` |
| Luz | `#34D399` | `oklch(0.8 0.15 165)` | Destaque (`accent`). Nunca como cor de texto |
| Névoa | `#F6F8F7` | `oklch(0.975 0.004 170)` | Fundo claro |
| Tinta | `#0F1F1B` | `oklch(0.24 0.025 175)` | Texto e fundo escuro |

### Cores com significado no Abby Licit (decisão deste produto, derivadas da paleta)

| O quê | Regra | Token |
|---|---|---|
| Nota do ranking | Acima do corte do alerta imediato: selo cheio. Entre o corte do resumo e o do imediato: selo suave. Abaixo: texto neutro, sem selo | `bg-primary text-primary-foreground` / `bg-primary/10 text-primary` / `text-muted-foreground` |
| Prazo até a abertura | Mais de 3 dias úteis: neutro. De 1 a 3 dias úteis: atenção. Menos de 1 dia útil ou hoje: crítico. Encerrado: apagado e riscado | `text-muted-foreground` / `text-warning` / `text-critical` / `text-muted-foreground line-through` |
| Documento da pasta (fase 2) | Válido, vence em até 15 dias, vencido, aguardando sua confirmação | `success` / `warning` / `critical` / `muted` |
| Checklist do edital (fase 2) | Tem válido, vence antes da disputa, falta | `success` / `warning` / `critical` |
| Preço da proposta (fase 3) | Acima do valor de referência, abaixo do piso de inexequível | `warning` / `critical` |
| Edital novo desde a última visita | Ponto de 8 px antes do título | `bg-accent` (Luz) |
| Gráficos | Custo de IA por dia em `chart-1`; séries extras em `chart-2` a `chart-5`, depois repetir com 60% de opacidade | `chart-*` |

Situação do edital (aberta, suspensa, revogada, anulada) é texto com ícone, não cor: só "suspensa" usa `warning`, e revogada/anulada usam `muted-foreground`. Vermelho fica reservado ao que pede ação agora.

## Ícones (lucide-react)

| Uso | Ícone |
|---|---|
| Serviço | `Wrench` |
| Equipamento | `Package` |
| Fonte PNCP | `Landmark` |
| Fonte diário oficial | `Newspaper` |
| Dispensa | `Zap` |
| Prazo | `CalendarClock` |
| Local / distância | `MapPin` |
| Citação de página | `FileText` |
| Marcar "serve" / "não serve" | `ThumbsUp` / `ThumbsDown` |
| Descartar | `EyeOff` |
| Pasta de documentos | `FolderCheck` |
| Proposta | `FileSpreadsheet` |
| Saúde do sistema | `Activity` |
| Configurações | `Settings` |

## Tokens (copiar para `apps/web/src/styles.css`)

São os mesmos tokens da família, sem mudança. Os tokens `success`, `warning` e `critical` já existem e cobrem as cores com significado acima.

```css
@import "tailwindcss";
@import "tw-animate-css";

@custom-variant dark (&:is(.dark *));

@theme inline {
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --radius-2xl: calc(var(--radius) + 8px);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-ring-offset-background: var(--background);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-critical: var(--critical);
  --font-sans: "Onest", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}

:root {
  --radius: 0.625rem;
  --background: oklch(0.975 0.004 170); /* Névoa */
  --foreground: oklch(0.24 0.025 175); /* Tinta */
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.24 0.025 175);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.24 0.025 175);
  --primary: oklch(0.47 0.075 175); /* Vidro */
  --primary-foreground: oklch(0.98 0.005 170);
  --secondary: oklch(0.955 0.006 170);
  --secondary-foreground: oklch(0.24 0.025 175);
  --muted: oklch(0.955 0.006 170);
  --muted-foreground: oklch(0.5 0.02 175);
  --accent: oklch(0.8 0.15 165); /* Luz */
  --accent-foreground: oklch(0.24 0.025 175);
  --destructive: oklch(0.55 0.2 25);
  --destructive-foreground: oklch(0.98 0.01 260);
  --border: oklch(0.24 0.025 175 / 12%);
  --input: oklch(0.24 0.025 175 / 16%);
  --ring: oklch(0.47 0.075 175);
  --success: oklch(0.55 0.13 160);
  --warning: oklch(0.7 0.15 75);
  --critical: oklch(0.55 0.2 25);
  --chart-1: oklch(0.55 0.1 175);
  --chart-2: oklch(0.7 0.15 75);
  --chart-3: oklch(0.55 0.2 25);
  --chart-4: oklch(0.6 0.12 235);
  --chart-5: oklch(0.6 0.14 300);
  --sidebar: oklch(0.99 0.003 170);
  --sidebar-foreground: oklch(0.32 0.025 175);
  --sidebar-primary: oklch(0.47 0.075 175);
  --sidebar-primary-foreground: oklch(0.98 0.005 170);
  --sidebar-accent: oklch(0.945 0.014 170);
  --sidebar-accent-foreground: oklch(0.24 0.025 175);
  --sidebar-border: oklch(0.24 0.025 175 / 9%);
  --sidebar-ring: oklch(0.47 0.075 175);
}

.dark {
  --background: oklch(0.145 0.02 260);
  --foreground: oklch(0.92 0.01 250);
  --card: oklch(0.18 0.02 260);
  --card-foreground: oklch(0.92 0.01 250);
  --popover: oklch(0.19 0.02 260);
  --popover-foreground: oklch(0.92 0.01 250);
  --primary: oklch(0.72 0.16 165);
  --primary-foreground: oklch(0.145 0.02 260);
  --secondary: oklch(0.24 0.02 260);
  --secondary-foreground: oklch(0.92 0.01 250);
  --muted: oklch(0.22 0.02 260);
  --muted-foreground: oklch(0.62 0.02 255);
  --accent: oklch(0.72 0.16 165);
  --accent-foreground: oklch(0.145 0.02 260);
  --destructive: oklch(0.62 0.22 22);
  --destructive-foreground: oklch(0.98 0.01 260);
  --border: oklch(1 0 0 / 8%);
  --input: oklch(1 0 0 / 10%);
  --ring: oklch(0.72 0.16 165);
  --success: oklch(0.72 0.16 165);
  --warning: oklch(0.78 0.16 75);
  --critical: oklch(0.65 0.22 22);
  --sidebar: oklch(0.16 0.02 260);
  --sidebar-foreground: oklch(0.85 0.01 255);
  --sidebar-primary: oklch(0.72 0.16 165);
  --sidebar-primary-foreground: oklch(0.145 0.02 260);
  --sidebar-accent: oklch(0.22 0.02 260);
  --sidebar-accent-foreground: oklch(0.92 0.01 250);
  --sidebar-border: oklch(1 0 0 / 6%);
  --sidebar-ring: oklch(0.72 0.16 165);
}

@layer base {
  * { border-color: var(--color-border); }
  html, body, #root { height: 100%; }
  body {
    background-color: var(--color-background);
    color: var(--color-foreground);
    font-family: var(--font-sans);
    font-feature-settings: "cv11", "ss01";
  }
}
```

## Padrões de tela (iguais aos do abby-map e do abby-cash)

**Menu lateral (desktop, a partir de 1024 px):** um trilho de 64 px que expande para 240 px no hover, com a marca no topo:

```tsx
<div className="flex h-10 w-full items-center gap-3 px-3 mb-4">
  <img src="/marca.svg" alt="" className="size-10 shrink-0 dark:brightness-125" />
  <span className="hidden whitespace-nowrap text-base font-semibold tracking-tight group-hover/rail:inline">
    abby <span className="font-medium text-muted-foreground">licit</span>
  </span>
</div>
```

Destinos do trilho: Editais, Marcados, Pasta (fase 2), Propostas (fase 3), Saúde e, no rodapé do trilho, Configurações e o menu do usuário (tema, sair).

**Celular:** barra inferior com até 5 destinos e marca de 32 px no topo. Fase 1: Editais, Marcados, Configurações, Mais (Saúde, tema, sair). Na fase 2 a Pasta entra no lugar de Configurações, que vai para Mais; na fase 3 Propostas entra antes de Mais.

**Login:** cartão centralizado `max-w-sm rounded-2xl border bg-card p-8 shadow-sm`, marca de 64 px, `abby` em 24 px peso 600, com `licit` em `text-muted-foreground` logo abaixo.

**Alternância de tema:** botão nas Configurações e no menu do usuário, usando `useTema()` (copiado de `docs/design/marca/use-tema.ts.txt` para `apps/web/src/lib/use-tema.ts`). O script `TEMA_BOOT` roda inline no `<head>` do `index.html`.

## Arquivos da marca no web

| Arquivo em `apps/web/public/` | Origem |
|---|---|
| `marca.svg` | copiar de `docs/design/marca/marca.svg` |
| `favicon.png` (256) | copiar de `docs/design/marca/favicon.png` |
| `icon-192.png`, `icon-512.png` | receita `fav` de `logomarca.md` em 192 e 512 |
| `icon-maskable-512.png` | receita `icon` de `logomarca.md` (fundo Vidro), com escala `.56` (zona segura) |
| `apple-touch-icon.png` (180) | receita `icon` em 180 |

**Manifest do PWA:** `name: "abby licit"`, `short_name: "abby licit"`, `theme_color: "#0E6B5C"`, `background_color: "#F6F8F7"`, `display: "standalone"`, `lang: "pt-BR"`, com os ícones acima (o maskable com `purpose: "maskable"`). O painel é aberto muito no celular, então o PWA entra já na T04.

**`<head>`:** Google Fonts (Onest e JetBrains Mono), `rel="icon"` → `/favicon.png`, `apple-touch-icon` → `/apple-touch-icon.png`, `mask-icon` com a cor `#0E6B5C`, `<meta name="theme-color" content="#0E6B5C">`, `<title>abby licit</title>`.

## Mensagens no Telegram

Os alertas saem pelo bot do Telegram, e o texto se apresenta como **abby licit** (em negrito e minúsculas) na primeira linha, como em `packages/core/src/alertas/montar.ts`. Sem emoji de martelo ou de dinheiro. Os emojis ficam restritos aos de status: ✅ confirmação, ⚠️ prazo curto ou alerta do sistema, ⚡ dispensa nova, 📅 prazo chegando.
