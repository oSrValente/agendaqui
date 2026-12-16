import type { NextConfig } from "next";

/** domínios que o site usa de verdade (o resto fica bloqueado pela CSP) */
const SUPABASE = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://bxbvncghnxrxospxivmp.supabase.co").replace(/\/$/, "");
const SUPABASE_WS = SUPABASE.replace(/^https:/, "wss:");
const dev = process.env.NODE_ENV !== "production";

const CSP = [
  "default-src 'self'",
  // o Next.js põe scripts pequenos direto na página (hidratação), por isso 'unsafe-inline'
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // fotos: Supabase (portfólio, perfil) e Google (foto de quem entra com o Google); QR do Pix vem em data:
  `img-src 'self' data: blob: ${SUPABASE} https://*.googleusercontent.com`,
  "font-src 'self' data:",
  // banco e login (Supabase); o login com Google e o Mercado Pago abrem por redirecionamento, não por aqui
  `connect-src 'self' ${SUPABASE} ${SUPABASE_WS}`,
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "report-uri /api/csp",
].join("; ");

const cabecalhos = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // por enquanto só AVISA (Report-Only): nada é bloqueado. Depois de conferir os avisos em /api/csp, trocar para "Content-Security-Policy"
  { key: "Content-Security-Policy-Report-Only", value: CSP },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: cabecalhos }];
  },
};

export default nextConfig;
