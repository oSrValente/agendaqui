"use client";
import { useEffect, useState } from "react";
import { MARCA } from "@/config/marca";
import { icone, svgSrc } from "@/lib/logo";
import type { PedidoInstalar } from "@/components/Instalacao";

type Tipo = "carregando" | "instalado" | "iphone" | "iphone-app" | "android" | "android-app" | "computador";

/** navegadores de dentro de outros apps (Instagram, Facebook, TikTok...) não instalam atalhos */
const DENTRO_DE_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Line\/|Snapchat|Pinterest|LinkedInApp|Twitter/i;

function descobrir(): Tipo {
  const ua = navigator.userAgent;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "instalado";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const app = DENTRO_DE_APP.test(ua) || (android && /; wv\)/.test(ua));
  if (ios) return app ? "iphone-app" : "iphone";
  if (android) return app ? "android-app" : "android";
  return "computador";
}

const Compartilhar = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-label="ícone Compartilhar" style={{ verticalAlign: "-4px" }}>
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10H16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

function Passos({ itens }: { itens: React.ReactNode[] }) {
  return <ol className="passos-instalar">{itens.map((t, i) => <li key={i}><span className="num">{i + 1}</span><span>{t}</span></li>)}</ol>;
}

export function Instalar() {
  const [tipo, setTipo] = useState<Tipo>("carregando");
  const [pedido, setPedido] = useState<PedidoInstalar | null>(null);
  const [feito, setFeito] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const n = MARCA.nome;
  const endereco = `${MARCA.site}/instalar`;

  useEffect(() => {
    setTipo(descobrir());
    const ler = () => setPedido(window.__pedidoInstalar || null);
    ler();
    const pronto = () => setFeito(true);
    window.addEventListener("pedido-instalar", ler);
    window.addEventListener("appinstalled", pronto);
    return () => { window.removeEventListener("pedido-instalar", ler); window.removeEventListener("appinstalled", pronto); };
  }, []);

  async function instalar() {
    if (!pedido) return;
    await pedido.prompt();
    const { outcome } = await pedido.userChoice;
    window.__pedidoInstalar = null;
    setPedido(null);
    if (outcome === "accepted") setFeito(true);
  }

  async function copiar() {
    try { await navigator.clipboard.writeText(endereco); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* sem permissão */ }
  }

  let corpo: React.ReactNode = null;
  if (feito || tipo === "instalado") {
    corpo = <p>Pronto! O {n} já está na tela inicial do seu celular. É só tocar no ícone para abrir.</p>;
  } else if (tipo === "iphone") {
    corpo = <>
      <p>No iPhone o próprio Safari faz o atalho. São 3 toques:</p>
      <Passos itens={[
        <>Toque no botão <b>Compartilhar</b> <Compartilhar /> (no iOS mais novo ele fica dentro do botão <b>···</b>).</>,
        <>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</>,
        <>Toque em <b>Adicionar</b>, no canto de cima.</>,
      ]} />
      <p className="muted" style={{ fontSize: ".85rem" }}>Se não aparecer a opção, abra esta página no Safari: {endereco}</p>
    </>;
  } else if (tipo === "iphone-app") {
    corpo = <>
      <p>Você abriu o link dentro de outro aplicativo, que não deixa criar o atalho. Abra no Safari:</p>
      <Passos itens={[
        <>Toque nos <b>···</b> (ou no ícone de bússola) e escolha <b>Abrir no navegador</b> ou <b>Abrir no Safari</b>.</>,
        <>No Safari, siga as instruções que vão aparecer nesta página.</>,
      ]} />
      <button className="btn" onClick={copiar}>{copiado ? "Link copiado" : "Copiar o link"}</button>
    </>;
  } else if (tipo === "android-app") {
    const intent = `intent://${endereco.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`;
    corpo = <>
      <p>Você abriu o link dentro de outro aplicativo, que não deixa criar o atalho. Abra no Chrome para continuar:</p>
      <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
        <a className="btn primary" href={intent}>Abrir no Chrome</a>
        <button className="btn" onClick={copiar}>{copiado ? "Link copiado" : "Copiar o link"}</button>
      </div>
    </>;
  } else if (tipo === "android" || tipo === "computador") {
    corpo = pedido ? <>
      <p>Toque no botão abaixo e confirme. O ícone do {n} vai aparecer na tela inicial, como um aplicativo.</p>
      <button className="btn primary grande" onClick={instalar}>Instalar o {n}</button>
    </> : <>
      <p>{tipo === "android" ? "Para colocar o atalho na tela inicial:" : "Para criar o atalho no computador:"}</p>
      <Passos itens={tipo === "android" ? [
        <>Toque nos <b>três pontinhos ⋮</b> do navegador (no canto de cima ou de baixo).</>,
        <>Escolha <b>Adicionar à tela inicial</b> ou <b>Instalar app</b>.</>,
        <>Toque em <b>Instalar</b> ou <b>Adicionar</b>.</>,
      ] : [
        <>No Chrome ou no Edge, clique no ícone de instalar na barra de endereço, ou no menu <b>⋮</b> &gt; <b>Instalar {n}</b>.</>,
        <>No celular é ainda mais fácil: abra {endereco} nele.</>,
      ]} />
    </>;
  }

  return (
    <article className="card instalar">
      <img src={svgSrc(icone(96))} width={72} height={72} alt="" />
      <h1>{n} na tela inicial</h1>
      <p className="muted">Abra o {n} com um toque, direto do seu celular, sem baixar nada na loja.</p>
      {tipo === "carregando" ? <p className="muted">Carregando…</p> : corpo}
      <a href="/" className="muted" style={{ fontSize: ".9rem" }}>Ir para o {n}</a>
    </article>
  );
}
