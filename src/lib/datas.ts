import { DIAS, FUSO, MESES } from "./constantes";

/** Data e hora "de agora" no fuso do Brasil, independente do aparelho. */
function agoraBR() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { data: `${g("year")}-${g("month")}-${g("day")}`, min: Number(g("hour")) * 60 + Number(g("minute")) };
}
export const iso = (d: Date) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => agoraBR().data;
export const nowMin = () => agoraBR().min;
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const dow = (s: string) => parse(s).getDay();
export const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
export const toHM = (n: number) => String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
export const fmtDate = (s: string) => { const d = parse(s); return DIAS[d.getDay()] + ", " + d.getDate() + " " + MESES[d.getMonth()]; };
/** igual a fmtDate, com o mês em maiúsculas (ex.: "Qua, 2 DEZ") */
export const fmtDateM = (s: string) => { const d = parse(s); return DIAS[d.getDay()] + ", " + d.getDate() + " " + MESES[d.getMonth()].toUpperCase(); };
export const fmtBR = (s?: string | null) => { if (!s) return ""; const [y, m, d] = s.split("-"); return d + "/" + m + "/" + y; };
export const idade = (s?: string | null) => { if (!s) return null; const b = parse(s), n = parse(today()); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a; };
export const hhmm = (ms: number) => new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
/** milissegundos até a data/hora informada (no fuso do Brasil) */
export function msAte(data: string, hora: string) {
  const a = agoraBR();
  const dias = (parse(data).getTime() - parse(a.data).getTime()) / 864e5;
  return (Math.round(dias) * 1440 + toMin(hora) - a.min) * 60000;
}
