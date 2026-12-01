"use client";
import { useEffect, useState } from "react";

let cache: Record<string, string[]> | null = null;
let pedido: Promise<Record<string, string[]>> | null = null;

/** Municípios do IBGE (5.571), carregados uma vez só. */
export function useCidades() {
  const [c, setC] = useState(cache);
  useEffect(() => {
    if (cache) return;
    pedido = pedido || fetch("/cidades.json").then((r) => r.json());
    pedido.then((d) => { cache = d; setC(d); });
  }, []);
  return c;
}
