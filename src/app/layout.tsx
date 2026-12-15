import { RodapeFrase } from "@/components/RodapeFrase";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/App";
import { Cabecalho } from "@/components/Cabecalho";
import { MARCA } from "@/config/marca";
import { Instalacao } from "@/components/Instalacao";

const display = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: { default: MARCA.nome, template: `%s · ${MARCA.nome}` },
  description: MARCA.descricao,
  metadataBase: new URL(MARCA.site),
  openGraph: { type: "website", siteName: MARCA.nome, title: MARCA.nome, description: MARCA.descricao, locale: "pt_BR", url: MARCA.site },
  appleWebApp: { capable: true, title: MARCA.nome, statusBarStyle: "default" },
  twitter: { card: "summary_large_image", title: MARCA.nome, description: MARCA.descricao },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#1F5FD1" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="light" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <AppProvider>
          <Instalacao />
          <Cabecalho />
          <main className="wrap">{children}</main>
          <footer><div className="wrap">
            <RodapeFrase />
            <span className="row" style={{ gap: 14 }}><a href="/instalar">Instalar no celular</a><a href="/privacidade">Privacidade</a><a href="/termos">Termos de uso</a></span>
          </div></footer>
        </AppProvider>
      </body>
    </html>
  );
}
