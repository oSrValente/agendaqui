import { ImageResponse } from "next/og";
import { MARCA } from "@/config/marca";
import { COR, logotipo, svgSrc } from "@/lib/logo";

// imagem que aparece quando o link do site é enviado (WhatsApp, redes sociais etc.)
export const alt = `${MARCA.nome} · ${MARCA.descricao}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagem() {
  const proprio = MARCA.nome === "AgendAqui";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: COR.nuvem, gap: 34 }}>
        {proprio
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={svgSrc(logotipo("claro", 190))} width={919} height={190} alt="" />
          : <div style={{ display: "flex", fontSize: 110, fontWeight: 800, color: COR.noite, letterSpacing: -2 }}><span>{MARCA.parte1}</span><span style={{ color: COR.azul }}>{MARCA.parte2}</span></div>}
        <div style={{ fontSize: 44, color: COR.cinza }}>{MARCA.descricao}</div>
        <div style={{ display: "flex", background: COR.sol, color: COR.noite, fontSize: 36, fontWeight: 800, padding: "12px 34px", borderRadius: 999 }}>Marcou, tá marcado.</div>
      </div>
    ),
    size,
  );
}
