"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "./App";
import { Carregando } from "./ui";

/** só mostra o conteúdo para quem entrou na conta (e, se pedido, para quem tem negócio) */
export function Protegido({ children, fornecedor }: { children: React.ReactNode; fornecedor?: boolean }) {
  const app = useApp(); const router = useRouter();
  const ok = !app.carregando && app.uid && app.perfil && (!fornecedor || app.fornecedor);
  useEffect(() => {
    if (app.carregando) return;
    if (!app.uid) router.replace("/entrar?volta=" + encodeURIComponent(location.pathname + location.search));
    else if (!app.perfil) router.replace("/entrar?completar=1");
    else if (fornecedor && !app.fornecedor) router.replace("/agenda");
  }, [app.carregando, app.uid, app.perfil, app.fornecedor, fornecedor, router]);
  return ok ? <>{children}</> : <Carregando />;
}
