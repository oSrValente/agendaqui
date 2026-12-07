import { imagemPerfil } from "@/lib/imagemPerfil";

// prévia que aparece quando o link do profissional é enviado (WhatsApp, Instagram etc.)
export const alt = "Agende online";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Imagem({ params }: { params: Promise<{ slug: string }> }) {
  return imagemPerfil((await params).slug, "previa");
}
