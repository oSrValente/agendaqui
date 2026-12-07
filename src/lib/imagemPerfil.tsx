import { ImageResponse } from "next/og";
import { MARCA } from "@/config/marca";
import { caminhoAgenda } from "@/lib/link";
import { categoriasTxt, fornecedorPublico } from "@/lib/publico";

const AZUL = "#1f5fd1", TINTA = "#14202e", CINZA = "#4a5868", FUNDO = "#f3f5f8";
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" viewBox="0 0 26 26"><rect x="2" y="4" width="22" height="20" rx="5" fill="${AZUL}"/><rect x="7" y="1" width="3" height="6" rx="1.5" fill="${TINTA}"/><rect x="16" y="1" width="3" height="6" rx="1.5" fill="${TINTA}"/><path d="M8 15l3.5 3.5L18 12" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const logoSrc = `data:image/svg+xml;utf8,${encodeURIComponent(LOGO)}`;
const site = MARCA.site.replace(/^https?:\/\//, "");

/** imagem do profissional: "prévia" (1200x630, quando o link é enviado) ou "stories" (1080x1920, para o Instagram) */
export async function imagemPerfil(slug: string, tipo: "previa" | "stories") {
  const { f } = await fornecedorPublico(slug);
  const st = tipo === "stories";
  const size = st ? { width: 1080, height: 1920 } : { width: 1200, height: 630 };
  const nome = f?.nome || MARCA.nome;
  const sub = f ? [categoriasTxt(f), f.cidade && `${f.cidade}/${f.uf}`].filter(Boolean).join(" · ") : MARCA.descricao;
  const link = site + (f ? caminhoAgenda(f.slug) : "");
  const foto = f?.foto && /^https:\/\//.test(f.foto) ? f.foto : null;
  const lado = st ? 420 : 300;
  const servs = st && f ? f.servicos.slice(0, 4) : [];
  const avatar = foto
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={foto} width={lado} height={lado} style={{ borderRadius: lado, objectFit: "cover", border: `10px solid #fff` }} alt="" />
    : <div style={{ width: lado, height: lado, borderRadius: lado, background: AZUL, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: lado * 0.45, fontWeight: 800 }}>{nome.trim().charAt(0).toUpperCase()}</div>;
  const marca = <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={logoSrc} width={st ? 80 : 56} height={st ? 80 : 56} alt="" />
    <div style={{ display: "flex", fontSize: st ? 60 : 42, fontWeight: 800, color: TINTA }}><span>{MARCA.parte1}</span><span style={{ color: AZUL }}>{MARCA.parte2}</span></div>
  </div>;
  const corpo = st ? (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", background: FUNDO, padding: "140px 80px 160px" }}>
      {marca}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 36 }}>
        {avatar}
        <div style={{ display: "flex", fontSize: 84, fontWeight: 800, color: TINTA, textAlign: "center", lineHeight: 1.05 }}>{nome}</div>
        {sub && <div style={{ display: "flex", fontSize: 44, color: CINZA, textAlign: "center" }}>{sub}</div>}
        {servs.length > 0 && <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginTop: 10 }}>
          {servs.map((s, i) => <div key={i} style={{ display: "flex", fontSize: 40, color: TINTA }}>{s.nome}</div>)}</div>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
        <div style={{ display: "flex", background: AZUL, color: "#fff", fontSize: 64, fontWeight: 800, padding: "30px 80px", borderRadius: 999 }}>Agende online</div>
        <div style={{ display: "flex", fontSize: 42, color: TINTA, fontWeight: 600 }}>{link}</div>
      </div>
    </div>
  ) : (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: FUNDO, padding: "0 70px", gap: 60 }}>
      {avatar}
      <div style={{ display: "flex", flexDirection: "column", gap: 18, flex: 1 }}>
        <div style={{ display: "flex", fontSize: nome.length > 24 ? 60 : 76, fontWeight: 800, color: TINTA, lineHeight: 1.05 }}>{nome}</div>
        {sub && <div style={{ display: "flex", fontSize: 36, color: CINZA }}>{sub}</div>}
        <div style={{ display: "flex", marginTop: 14 }}><div style={{ display: "flex", background: AZUL, color: "#fff", fontSize: 40, fontWeight: 800, padding: "16px 40px", borderRadius: 999 }}>Agende online</div></div>
        <div style={{ display: "flex", marginTop: 18 }}>{marca}</div>
      </div>
    </div>
  );
  try { return new ImageResponse(corpo, size); }
  catch { return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: FUNDO }}>{marca}</div>, size); }
}
