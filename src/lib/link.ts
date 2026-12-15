import { MARCA } from "@/config/marca";

/** nomes que já são páginas do site: um profissional com esse endereço usa o link /f/... */
const RESERVADOS = new Set(["f", "agenda", "painel", "perfil", "entrar", "privacidade", "termos", "api", "auth", "nova-senha", "opengraph-image", "icon.svg", "favicon.ico", "cidades.json", "robots.txt", "sitemap.xml", "instalar", "manifest.webmanifest", "sw.js", "apple-icon.png"]);

/** caminho curto da página do profissional (ex.: /barbearia-dom-bigode) */
export const caminhoAgenda = (slug: string) => (RESERVADOS.has(slug) ? `/f/${slug}` : `/${slug}`);

/** link completo para compartilhar (ex.: https://agendaqui.me/barbearia-dom-bigode) */
export const linkAgenda = (slug: string) => MARCA.site + caminhoAgenda(slug);

/** texto pronto para o profissional mandar aos clientes */
export const msgLinkAgenda = (nome: string, slug: string) =>
  `Olá! Agora você pode agendar seu horário comigo (${nome}) direto pelo ${MARCA.nome}: escolha o serviço, o dia e o horário livre. ${linkAgenda(slug)}`;
