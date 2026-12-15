"use client";
import { useEffect } from "react";

/** evento do Chrome/Android que permite abrir a janela "Instalar app" com um toque */
export type PedidoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

declare global {
  interface Window { __pedidoInstalar?: PedidoInstalar | null }
}

/** registra o service worker e guarda o pedido de instalação para a página /instalar */
export function Instalacao() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const guardar = (e: Event) => {
      e.preventDefault();
      window.__pedidoInstalar = e as PedidoInstalar;
      window.dispatchEvent(new Event("pedido-instalar"));
    };
    const instalado = () => { window.__pedidoInstalar = null; window.dispatchEvent(new Event("pedido-instalar")); };
    window.addEventListener("beforeinstallprompt", guardar);
    window.addEventListener("appinstalled", instalado);
    return () => { window.removeEventListener("beforeinstallprompt", guardar); window.removeEventListener("appinstalled", instalado); };
  }, []);
  return null;
}
