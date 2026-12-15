import type { Metadata } from "next";
import { MARCA } from "@/config/marca";
import { Instalar } from "./Instalar";

export const metadata: Metadata = {
  title: "Instalar no celular",
  description: `Coloque o ${MARCA.nome} na tela inicial do seu celular, como um aplicativo.`,
};

export default function Pagina() {
  return <Instalar />;
}
