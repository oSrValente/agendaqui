import { ImageResponse } from "next/og";
import { MARCA } from "@/config/marca";

// imagem que aparece quando o link do site é enviado (WhatsApp, redes sociais etc.)
export const alt = `${MARCA.nome} · ${MARCA.descricao}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" viewBox="0 0 26 26"><rect x="2" y="4" width="22" height="20" rx="5" fill="#1f5fd1"/><rect x="7" y="1" width="3" height="6" rx="1.5" fill="#14202e"/><rect x="16" y="1" width="3" height="6" rx="1.5" fill="#14202e"/><path d="M8 15l3.5 3.5L18 12" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export default function Imagem() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#f3f5f8", gap: 28 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;utf8,${encodeURIComponent(LOGO)}`} width={220} height={220} alt="" />
        <div style={{ display: "flex", fontSize: 110, fontWeight: 800, color: "#14202e", letterSpacing: -2 }}>
          <span>{MARCA.parte1}</span><span style={{ color: "#1f5fd1" }}>{MARCA.parte2}</span>
        </div>
        <div style={{ fontSize: 44, color: "#4a5868" }}>{MARCA.descricao}</div>
      </div>
    ),
    size,
  );
}
