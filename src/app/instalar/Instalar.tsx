"use client";
import { useEffect, useState } from "react";
import { MARCA } from "@/config/marca";
import { icone, svgSrc } from "@/lib/logo";
import type { PedidoInstalar } from "@/components/Instalacao";

type Tipo = "carregando" | "instalado" | "iphone" | "iphone-app" | "android" | "android-app" | "computador";

/** navegadores de dentro de outros apps (Instagram, Facebook, TikTok...) não instalam atalhos */
const DENTRO_DE_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Line\/|Snapchat|Pinterest|LinkedInApp|Twitter|GSA\//i;
/** no iPhone, outros navegadores (Chrome, Firefox, Edge) também vão para o Safari */
const OUTRO_NAV_IOS = /CriOS|FxiOS|EdgiOS|OPiOS/i;

/** Safari 26+ (iOS 26) esconde o Compartilhar dentro do botão ··· no canto de baixo */
function safariVersao() {
  const m = navigator.userAgent.match(/Version\/(\d+)/);
  return m ? Number(m[1]) : 0;
}
const eIpad = () => /iPad/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function descobrir(): Tipo {
  const ua = navigator.userAgent;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "instalado";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const app = DENTRO_DE_APP.test(ua) || (android && /; wv\)/.test(ua));
  if (ios) return app || OUTRO_NAV_IOS.test(ua) ? "iphone-app" : "iphone";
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
  const safariLink = `x-safari-${endereco}`;
  const chromeLink = `intent://${endereco.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`;

  useEffect(() => {
    const t = descobrir();
    setTipo(t);
    // dentro do Instagram/Facebook etc.: tenta pular direto para o Safari (iPhone) ou o Chrome (Android)
    if ((t === "iphone-app" || t === "android-app") && !sessionStorage.getItem("instalar-pulou")) {
      sessionStorage.setItem("instalar-pulou", "1");
      window.location.href = t === "iphone-app" ? safariLink : chromeLink;
    }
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
    const novo = safariVersao() >= 26;
    const ipad = eIpad();
    corpo = <>
      <p>Falta só confirmar. O iPhone pede que você mesmo toque:</p>
      <Passos itens={novo && !ipad ? [
        <>Toque no botão <b>···</b>, no canto de baixo, onde a seta está apontando.</>,
        <>Toque em <b>Compartilhar</b> <Compartilhar /> e depois em <b>Adicionar à Tela de Início</b> (se não aparecer, toque em <b>Mais</b>).</>,
        <>Toque em <b>Adicionar</b>, no canto de cima.</>,
      ] : [
        <>Toque no botão <b>Compartilhar</b> <Compartilhar />, {ipad ? "no canto de cima" : "na barra de baixo"}, onde a seta está apontando.</>,
        <>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</>,
        <>Toque em <b>Adicionar</b>, no canto de cima.</>,
      ]} />
      <div className={"seta-instalar " + (ipad ? "topo" : novo ? "direita" : "centro")} aria-hidden="true">
        <span className="balao">{novo && !ipad ? <>Toque em <b>···</b></> : <>Toque em <Compartilhar /></>}</span>
        <svg width="34" height="34" viewBox="0 0 24 24"><path d="M12 3v17M5 13l7 7 7-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
      <p className="muted" style={{ fontSize: ".85rem" }}>Se não aparecer a opção, abra esta página no Safari: {endereco}</p>
    </>;
  } else if (tipo === "iphone-app") {
    corpo = <>
      <p>No iPhone o atalho é criado pelo Safari. Abra esta página nele:</p>
      <a className="btn primary grande" href={safariLink}>Abrir no Safari</a>
      <p className="muted" style={{ fontSize: ".85rem" }}>Se o botão não funcionar:</p>
      <Passos itens={[
        <>Toque nos <b>···</b> (ou no ícone de bússola) e escolha <b>Abrir no navegador</b> ou <b>Abrir no Safari</b>.</>,
        <>No Safari, siga as instruções que vão aparecer nesta página.</>,
      ]} />
      <button className="btn" onClick={copiar}>{copiado ? "Link copiado" : "Copiar o link"}</button>
    </>;
  } else if (tipo === "android-app") {
    corpo = <>
      <p>Você abriu o link dentro de outro aplicativo, que não deixa criar o atalho. Abra no Chrome para continuar:</p>
      <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
        <a className="btn primary" href={chromeLink}>Abrir no Chrome</a>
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
