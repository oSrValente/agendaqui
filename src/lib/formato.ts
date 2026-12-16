import { COLORS } from "./constantes";

export const brl = (v: number | string) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const digits = (s?: string | null) => String(s || "").replace(/\D/g, "");
export function cpfValido(v: string) {
  const c = digits(v); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); let d = (s * 10) % 11; if (d === 10) d = 0; if (d !== Number(c[n])) return false; }
  return true;
}
export function cnpjValido(v: string) {
  const c = digits(v); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const p = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  for (const k of [12, 13]) { let s = 0; for (let i = 0; i < k; i++) s += Number(c[i]) * p[i + 13 - k]; let d = s % 11; d = d < 2 ? 0 : 11 - d; if (d !== Number(c[k])) return false; }
  return true;
}
/** mostra CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00) */
export const fmtCPF = (v?: string | null) => { const c = digits(v);
  if (c.length === 11) return c.slice(0, 3) + "." + c.slice(3, 6) + "." + c.slice(6, 9) + "-" + c.slice(9);
  if (c.length === 14) return c.slice(0, 2) + "." + c.slice(2, 5) + "." + c.slice(5, 8) + "/" + c.slice(8, 12) + "-" + c.slice(12);
  return v || ""; };
/** máscara enquanto digita: até 11 números vira CPF, com mais vira CNPJ */
export const mascaraCPF = (v: string) => { const d = digits(v).slice(0, 14);
  if (d.length <= 11) return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})$/, "$1.$2.$3/$4-$5"); };
export const docTipo = (v?: string | null) => (digits(v).length === 14 ? "CNPJ" : "CPF");
export const colorOf = (id: string) => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
export const initials = (n: string) => n.split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
export const waUrl = (tel: string, msg?: string) => { let d = digits(tel); if (d.length <= 11) d = "55" + d; return "https://wa.me/" + d + (msg ? "?text=" + encodeURIComponent(msg) : ""); };
export const emailValido = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
export const buscaGoogle = (nome?: string, end?: string, cidade?: string, uf?: string) =>
  "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([nome, end, cidade, uf].filter(Boolean).join(", "));
/** traduz mensagens de erro do banco/login para algo legível */
export function msgErro(e: unknown): string {
  const m = (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e || "")).trim();
  if (/email.*(invalid|not valid|format)|invalid.*email|validate email/i.test(m)) return "Este e-mail não é aceito. Confira se digitou certo ou use outro e-mail.";
  if (/provider is not enabled|Unsupported provider/i.test(m)) return "O login com Google ainda não está ligado. Use e-mail e senha por enquanto.";
  if (/signups? not allowed|signup.*disabled/i.test(m)) return "Novos cadastros estão desligados no momento.";
  if (/same.*password|different from the old/i.test(m)) return "A nova senha precisa ser diferente da atual.";
  if (/weak password|password.*(short|weak)/i.test(m)) return "A senha precisa ter pelo menos 6 caracteres.";
  if (/Email link is invalid|expired/i.test(m)) return "O link expirou ou já foi usado. Peça um novo.";
  if (/Invalid login credentials/i.test(m)) return "E-mail ou senha incorretos.";
  if (/Email not confirmed/i.test(m)) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  // resposta genérica: não confirma se o e-mail tem conta (evita descobrir quem é cliente do site)
  if (/User already registered/i.test(m)) return "Não foi possível criar a conta com esses dados. Se você já tem conta, use a aba Entrar ou Esqueci minha senha.";
  if (/rate limit|too many/i.test(m)) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
  if (/Password should be/i.test(m)) return "A senha precisa ter pelo menos 6 caracteres.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Sem conexão com o servidor. Confira sua internet.";
  if (/duplicate key.*telefone/i.test(m)) return "Este telefone já está ligado a outra conta.";
  if (/duplicate key.*cpf/i.test(m)) return "Este CPF já está ligado a outra conta.";
  if (/Database error saving new user/i.test(m)) return "Não foi possível criar a conta. Confira os dados e tente de novo.";
  return m || "Algo deu errado. Tente de novo.";
}
/** duração em horas e minutos: 45 → "45 min", 60 → "1h", 90 → "1h 30min" */
export const fmtDur = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}min` : `${h}h`) : `${r} min`; };
/** preço do serviço ou da reserva, respeitando "a combinar" */
/** duração do serviço ou da reserva, respeitando "a combinar" */
export const durTxt = (s: { duracao: number; dur_a_combinar?: boolean }) => (s.dur_a_combinar ? "A combinar" : fmtDur(s.duracao));
export const precoTxt = (s: { preco: number; a_combinar?: boolean }) => (s.a_combinar ? "A combinar" : brl(s.preco));
/** máscara de telefone enquanto digita: (85) 9 0000-0000 ou (85) 0000-0000 */
export const mascaraTel = (v: string) => {
  const d = digits(v).slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = `(${d.slice(0, 2)}) `, r = d.slice(2);
  if (d.length <= 10) return ddd + (r.length > 4 ? `${r.slice(0, 4)}-${r.slice(4)}` : r);
  return ddd + `${r[0]} ${r.slice(1, 5)}-${r.slice(5)}`;
};
