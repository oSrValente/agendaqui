/**
 * Nome e identidade do app.
 * Para trocar o nome (ex.: "Marcaí" ou "Encaixa"), mude só este arquivo
 * ou defina NEXT_PUBLIC_APP_NOME na Vercel.
 *
 * O logotipo mostra o nome em duas partes: `parte1` normal e `parte2` colorida.
 */
const nomeEnv = (process.env.NEXT_PUBLIC_APP_NOME || "").trim();

const padrao = { parte1: "Agend", parte2: "Aqui" };

function dividir(nome: string) {
  // "AgendAqui" -> Agend + Aqui ; "Marcaí" -> Marca + í ; "Encaixa" -> Encai + xa
  const m = nome.match(/^(.+?)([A-ZÀ-Ý][^A-ZÀ-Ý]*)$/);
  if (m && m[1]) return { parte1: m[1], parte2: m[2] };
  const meio = Math.ceil(nome.length * 0.6);
  return { parte1: nome.slice(0, meio), parte2: nome.slice(meio) };
}

const partes = nomeEnv ? dividir(nomeEnv) : padrao;

export const MARCA = {
  nome: nomeEnv || padrao.parte1 + padrao.parte2,
  ...partes,
  descricao: "Agendamento online com profissionais da sua cidade.",
  site: "https://agendaqui.me",
  contato: (process.env.NEXT_PUBLIC_APP_CONTATO || "ricardirick@gmail.com").trim(),
};
