/**
 * Endereço de volta (?volta=, ?next=) seguro: só caminhos DENTRO do site.
 * Recusa "https://outro.site", "//outro.site", "/\outro.site", "javascript:" e caracteres de controle,
 * para ninguém usar um link do AgendAqui para mandar a pessoa a um site falso (open redirect).
 */
export function caminhoSeguro(v: unknown, padrao = "/"): string {
  if (typeof v !== "string") return padrao;
  const s = v.trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\") || s.length > 500) return padrao;
  if (/[\\\u0000-\u001f\u007f]/.test(s)) return padrao;
  try {
    const base = "https://agendaqui.invalid";
    const u = new URL(s, base);
    if (u.origin !== base) return padrao;
    return u.pathname + u.search + u.hash;
  } catch {
    return padrao;
  }
}
