"use client";
import { usePathname } from "next/navigation";
import { MARCA } from "@/config/marca";

/** a frase do rodapé não aparece na agenda profissional */
export function RodapeFrase() {
  const path = usePathname();
  if (path?.startsWith("/painel")) return <span />;
  return <span><b className="assinatura">Marcou, tá marcado.</b> {MARCA.nome} · {MARCA.descricao}</span>;
}
