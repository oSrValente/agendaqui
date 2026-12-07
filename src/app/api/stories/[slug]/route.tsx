import { imagemPerfil } from "@/lib/imagemPerfil";

/** imagem 1080x1920 para o profissional postar nos stories do Instagram */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return imagemPerfil((await params).slug, "stories");
}
