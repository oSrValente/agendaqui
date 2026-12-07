import type { Metadata } from "next";
import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { MARCA } from "@/config/marca";
import { linkAgenda } from "@/lib/link";
import { categoriasTxt, fornecedorPublico, type FornPublico } from "@/lib/publico";
import { PaginaFornecedor } from "./PaginaFornecedor";


export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { f } = await fornecedorPublico(slug);
  if (!f) return { title: "Profissional" };
  const cats = categoriasTxt(f);
  const lugar = f.cidade ? ` em ${f.cidade}/${f.uf}` : "";
  const title = `${f.nome}${cats ? ` · ${cats}` : ""}${lugar}`;
  const servs = f.servicos.slice(0, 4).map((s) => s.nome).join(", ");
  const description = [`Agende online com ${f.nome}${lugar}.`, servs && `Serviços: ${servs}.`, f.descricao].filter(Boolean).join(" ").slice(0, 300);
  const url = linkAgenda(f.slug);
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { type: "profile", title: `${f.nome} · Agende online`, description, url, siteName: MARCA.nome, locale: "pt_BR" },
    twitter: { card: "summary_large_image", title: `${f.nome} · Agende online`, description },
  };
}

const DIAS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** dados estruturados que o Google lê (negócio local, serviços, preços e horários) */
function dadosGoogle(f: FornPublico) {
  const horas = Object.entries(f.horarios || {}).filter(([, h]) => h?.ativo).flatMap(([d, h]) => {
    const dia = `https://schema.org/${DIAS[Number(d)]}`;
    return h.pausaIni && h.pausaFim
      ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: dia, opens: h.inicio, closes: h.pausaIni }, { "@type": "OpeningHoursSpecification", dayOfWeek: dia, opens: h.pausaFim, closes: h.fim }]
      : [{ "@type": "OpeningHoursSpecification", dayOfWeek: dia, opens: h.inicio, closes: h.fim }];
  });
  const url = linkAgenda(f.slug);
  return {
    "@context": "https://schema.org", "@type": "LocalBusiness", "@id": url, name: f.nome, url,
    description: f.descricao || undefined, image: f.foto || f.capa || undefined,
    address: f.cidade ? { "@type": "PostalAddress", addressLocality: f.cidade, addressRegion: f.uf, addressCountry: "BR" } : undefined,
    openingHoursSpecification: horas.length ? horas : undefined,
    potentialAction: { "@type": "ReserveAction", target: url, name: "Agendar" },
    aggregateRating: f.nota_qtd && f.nota_media != null
      ? { "@type": "AggregateRating", ratingValue: Number(f.nota_media).toFixed(1), reviewCount: f.nota_qtd, bestRating: 5, worstRating: 1 } : undefined,
    hasOfferCatalog: f.servicos.length ? {
      "@type": "OfferCatalog", name: "Serviços",
      itemListElement: f.servicos.map((s) => ({
        "@type": "Offer", itemOffered: { "@type": "Service", name: s.nome, description: s.descricao || undefined },
        ...(s.a_combinar || !s.preco ? {} : { price: s.preco.toFixed(2), priceCurrency: "BRL" }),
      })),
    } : undefined,
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { f } = await fornecedorPublico(slug);
  return <>
    {f && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dadosGoogle(f)).replace(/</g, "\\u003c") }} />}
    <Suspense fallback={<Carregando />}><PaginaFornecedor slug={slug} /></Suspense>
  </>;
}
