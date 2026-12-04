"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "./App";
import { Avatar, Ico } from "./ui";
import { LOGO, SWAP } from "./icones";
import { MARCA } from "@/config/marca";

export function Cabecalho() {
  const app = useApp();
  const path = usePathname();
  const router = useRouter();
  const links: [string, React.ReactNode][] = [];
  if (app.uid && app.perfil) {
    if (app.modoCliente) links.push(["/agenda", "Agenda"], ["/perfil", <><Avatar id={app.perfil.id} nome={app.perfil.nome} foto={app.perfil.foto || app.fornecedor?.foto} size={22} round />{app.perfil.nome.split(" ")[0]}</>], ["/", "Buscar"]);
    else if (app.fornecedor) links.push(["/painel", "Agenda"], [`/f/${app.fornecedor.slug}`, <><Avatar id={app.fornecedor.id} nome={app.fornecedor.nome} foto={app.fornecedor.foto} size={22} />{app.fornecedor.nome}</>], ["/", "Buscar"]);
  } else links.push(["/", "Buscar"]);
  const inicio = app.uid && app.perfil ? (app.modoCliente ? "/agenda" : "/painel") : "/";
  // ao trocar de modo, continua na mesma página; só as páginas "suas" trocam de par
  const trocar = () => {
    const m = app.modoCliente ? "fornecedor" : "cliente";
    const propria = app.fornecedor ? `/f/${app.fornecedor.slug}` : "";
    let destino = path;
    if (m === "fornecedor") { if (path === "/perfil" && propria) destino = propria; else if (path === "/agenda") destino = "/painel"; }
    else { if (propria && path === propria) destino = "/perfil"; else if (path === "/painel") destino = "/agenda"; }
    app.setModo(m);
    if (destino !== path) router.push(destino);
    app.toast(m === "cliente" ? "Agora você está usando o app como cliente." : "Agora você está usando o app como profissional.");
  };
  return (
    <header className="top"><div className="wrap">
      <Link className="logo" href={inicio} onClick={() => { if (path === inicio) window.dispatchEvent(new Event("agenda:inicio")); }}><Ico svg={LOGO} /><span>{MARCA.parte1}<b>{MARCA.parte2}</b></span></Link>
      <Link href="/" className={"buscatop" + (path === "/" ? " on" : "")}>Buscar</Link>
      {!app.carregando && (app.uid
        ? <button className="btn sm authlink" onClick={app.sair}>Sair</button>
        : <Link className={"btn sm authlink" + (path === "/entrar" ? " primary" : "")} href="/entrar"><span className="sohd">Criar conta / </span>Entrar</Link>)}
      <div className={"navrow" + (links.length === 1 && !app.fornecedor ? " so-busca" : "")}>
        <nav className="main">
          {links.map(([h, t]) => <Link key={h} href={h} className={(path === h ? "on" : "") + (h === "/" ? " nbusca" : "")} onClick={() => { if (path === h) window.dispatchEvent(new Event("agenda:inicio")); }}>{t}</Link>)}
          {app.fornecedor && <button className="modesw" onClick={trocar} title="Trocar a forma de usar o app"><Ico svg={SWAP} />{app.modoCliente ? "Usar como profissional" : "Usar como cliente"}</button>}
        </nav>
      </div>
    </div></header>
  );
}
