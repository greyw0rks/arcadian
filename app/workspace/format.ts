export const usd = (number: number, compact = false) => new Intl.NumberFormat("en-US", {
  currency: "USD", style: "currency", notation: compact ? "compact" : "standard", minimumFractionDigits: compact ? 0 : 2, maximumFractionDigits: 2,
}).format(number);
export const count = (number: number) => new Intl.NumberFormat("en-US").format(number);
export const percent = (number: number) => `${number.toFixed(2)}%`;
export const label = (value: string) => value.replace(/-/g, " ").replace(/\b\w/g, character => character.toUpperCase());
export const day = (epoch: number) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(epoch * 1000);
