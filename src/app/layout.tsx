import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/App";
import { Cabecalho } from "@/components/Cabecalho";
import { MARCA } from "@/config/marca";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: { default: MARCA.nome, template: `%s · ${MARCA.nome}` },
  description: MARCA.descricao,
  metadataBase: new URL(MARCA.site),
  openGraph: { siteName: MARCA.nome, locale: "pt_BR", type: "website", url: MARCA.site, title: MARCA.nome, description: MARCA.descricao },
  verification: process.env.NEXT_PUBLIC_GOOGLE_VERIFICACAO ? { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICACAO } : undefined,
};

// Dados estruturados: ajudam o Google a mostrar o nome e o logo do site na busca.
const dadosGoogle = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${MARCA.site}/#org`, name: MARCA.nome, url: MARCA.site, logo: `${MARCA.site}/icon.svg`, email: MARCA.contato },
    { "@type": "WebSite", "@id": `${MARCA.site}/#site`, name: MARCA.nome, url: MARCA.site, inLanguage: "pt-BR", publisher: { "@id": `${MARCA.site}/#org` } },
  ],
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="light" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dadosGoogle) }} />
        <AppProvider>
          <Cabecalho />
          <main className="wrap">{children}</main>
          <footer><div className="wrap">
            <span>{MARCA.nome} · {MARCA.descricao}</span>
            <span className="row" style={{ gap: 14 }}><a href="/privacidade">Privacidade</a><a href="/termos">Termos de uso</a></span>
          </div></footer>
        </AppProvider>
      </body>
    </html>
  );
}
