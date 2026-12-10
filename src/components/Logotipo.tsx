import { AGEND, AQUI, CHECK_I, LOGO_VIEWBOX } from "@/lib/logo";
import { MARCA } from "@/config/marca";

/** logotipo do manual: "Agend" em noite (branco no tema escuro) + "Aqui" em azul, pingo do i = check sol */
export function Logotipo({ altura = 30 }: { altura?: number }) {
  if (MARCA.nome !== "AgendAqui") return <><Calendario altura={altura} /><span>{MARCA.parte1}<b>{MARCA.parte2}</b></span></>;
  return (
    <svg className="logotipo" role="img" aria-label={MARCA.nome} height={altura} width={Math.round((altura * 870) / 180)} viewBox={LOGO_VIEWBOX}>
      <CalendarioPartes />
      <path d={AGEND} className="lg-agend" />
      <path d={AQUI} fill="#1F5FD1" />
      <path d={CHECK_I} fill="none" stroke="#FFB627" strokeWidth="10.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CalendarioPartes() {
  const grade = [];
  for (let l = 0; l < 3; l++) for (let c = 0; c < (l === 2 ? 3 : 4); c++)
    grade.push(<rect key={l + "-" + c} x={97.8 + c * 28.8} y={141.9 + l * 25.2} width="18" height="16.2" rx="4.5" fill="#fff" />);
  return <>
    <rect x="92.4" y="67.2" width="16.2" height="36" rx="8.1" className="lg-argola" />
    <rect x="191.4" y="67.2" width="16.2" height="36" rx="8.1" className="lg-argola" />
    <rect x="67.2" y="81.6" width="165.6" height="151.2" rx="39.6" fill="#1F5FD1" />
    <rect x="96" y="114" width="108" height="14.4" rx="7.2" fill="#fff" />
    {grade}
  </>;
}

function Calendario({ altura }: { altura: number }) {
  return <svg className="logotipo" aria-hidden="true" height={altura} width={altura} viewBox="60 60 180 180"><CalendarioPartes /></svg>;
}
