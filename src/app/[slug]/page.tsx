import { notFound } from "next/navigation";
import { fornecedorPublico } from "@/lib/publico";
import PaginaF, { generateMetadata } from "../f/[slug]/page";

/** link curto da agenda do profissional: agendaqui.me/nome-do-negocio */
export { generateMetadata };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { f, erro } = await fornecedorPublico(slug);
  if (!f && !erro) notFound();
  return PaginaF({ params });
}
