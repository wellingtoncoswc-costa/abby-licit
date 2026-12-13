const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const usd = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });

export const reais = (v: string | number) => brl.format(Number(v));
export const dolares = (v: string | number) => usd.format(Number(v));
