import { RodapeFrase } from "@/components/RodapeFrase";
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
  openGraph: { type: "website", siteName: MARCA.nome, title: MARCA.nome, description: MARCA.descricao, locale: "pt_BR", url: MARCA.site },
  twitter: { card: "summary_large_image", title: MARCA.nome, description: MARCA.descricao },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="light" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <AppProvider>
          <Cabecalho />
          <main className="wrap">{children}</main>
          <footer><div className="wrap">
            <RodapeFrase />
            <span className="row" style={{ gap: 14 }}><a href="/privacidade">Privacidade</a><a href="/termos">Termos de uso</a></span>
          </div></footer>
        </AppProvider>
      </body>
    </html>
  );
}
