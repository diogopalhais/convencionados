/** Números no formato português; espaço não separável entre o valor e a unidade. */
const NBSP = "\u00a0";
const decimal = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1 });
const oneDecimal = new Intl.NumberFormat("pt-PT", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const euro = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });

export const formatInt = (n: number) => n.toLocaleString("pt-PT");
export const formatPct = (n: number) => `${decimal.format(n)}%`;
export const formatEuro = (n: number) => euro.format(n);

export function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)}${NBSP}m`;
  return `${km < 10 ? oneDecimal.format(km) : Math.round(km)}${NBSP}km`;
}

/** Data ISO (aaaa-mm-dd) por extenso, sem depender do fuso horário. */
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("pt-PT", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));

export const formatPhone = (p: string) => p.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");

/** "10 000" nunca parte entre linhas. */
export const joinNumbers = (s: string) => s.replace(/(\d) (?=\d{3}\b)/g, "$1\u00a0");
