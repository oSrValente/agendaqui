export const FUSO = "America/Sao_Paulo";
export const PRAZO_MIN = 30;
export const MAXPORT = 20;
export const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const DIAS_LONG = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONG = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const ORDEM = [1, 2, 3, 4, 5, 6, 0];
/** serviços que cada tipo de profissional costuma oferecer (sugestões ao cadastrar um serviço) */
export const SERVICOS_POR_CAT: Record<string, string[]> = {
  "Barbeiro": ["Corte masculino", "Barba", "Corte + barba", "Pezinho", "Sobrancelha", "Pigmentação", "Corte infantil"],
  "Eletricista": ["Visita técnica", "Instalação de tomada", "Instalação de chuveiro", "Instalação de luminária", "Troca de disjuntor", "Revisão do quadro elétrico", "Instalação de ventilador de teto"],
  "Diarista": ["Faxina completa", "Limpeza leve", "Limpeza pós-obra", "Passar roupa", "Limpeza de vidros"],
  "Técnico de informática": ["Formatação", "Limpeza e manutenção", "Remoção de vírus", "Instalação de programas", "Configuração de rede Wi-Fi", "Troca de peças", "Backup de arquivos"],
  "Jardineiro/Podador": ["Corte de grama", "Poda de árvores", "Poda de arbustos", "Limpeza de jardim", "Plantio", "Manutenção mensal"],
  "Encanador": ["Visita técnica", "Desentupimento", "Conserto de vazamento", "Troca de torneira", "Instalação de caixa d'água", "Instalação de vaso sanitário"],
  "Frete": ["Frete pequeno", "Frete médio", "Mudança", "Entrega rápida", "Ajudante extra"],
  "Motorista": ["Corrida na cidade", "Viagem intermunicipal", "Transfer para aeroporto", "Motorista por hora", "Motorista para eventos"],
  "Manicure": ["Mão", "Pé", "Pé e mão", "Esmaltação em gel", "Alongamento de unhas", "Spa dos pés"],
  "Esteticista": ["Limpeza de pele", "Drenagem linfática", "Massagem modeladora", "Peeling", "Depilação", "Tratamento facial"],
  "Design de sobrancelha": ["Design de sobrancelha", "Design com henna", "Brow lamination", "Micropigmentação", "Buço"],
  "Cabeleireira": ["Corte feminino", "Escova", "Hidratação", "Coloração", "Mechas", "Progressiva", "Penteado"],
  "Massagista": ["Massagem relaxante", "Massagem terapêutica", "Quick massage", "Pedras quentes", "Reflexologia"],
  "Filmmaker": ["Vídeo para redes sociais", "Filmagem de evento", "Vídeo institucional", "Edição de vídeo", "Filmagem com drone"],
  "Instalador de ar condicionado": ["Instalação de ar condicionado", "Limpeza e higienização", "Manutenção preventiva", "Recarga de gás", "Desinstalação"],
};
export const CATS = [...new Set(["Beleza", "Saúde", "Bem-estar", "Pet", "Aulas", "Automotivo", "Fotografia", "Filmagem", "Contabilidade", "Consultoria em marketing", ...Object.keys(SERVICOS_POR_CAT)])]
  .sort((a, b) => a.localeCompare(b, "pt-BR"));
export const COLORS = ["#1f5fd1", "#0e8a6a", "#b4532c", "#7a3fc4", "#c2367a", "#2f7f9e", "#8a6d00", "#4b5b6e"];
export const UFN: Record<string, string> = { AC: "Acre", AL: "Alagoas", AM: "Amazonas", AP: "Amapá", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MG: "Minas Gerais", MS: "Mato Grosso do Sul", MT: "Mato Grosso", PA: "Pará", PB: "Paraíba", PE: "Pernambuco", PI: "Piauí", PR: "Paraná", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RO: "Rondônia", RR: "Roraima", RS: "Rio Grande do Sul", SC: "Santa Catarina", SE: "Sergipe", SP: "São Paulo", TO: "Tocantins" };
export const MAPSRE = /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i;
/**
 * Login social. Google fica ligado (para desligar: NEXT_PUBLIC_LOGIN_GOOGLE=0).
 * Apple fica escondido até ser configurado no Supabase; para mostrar: NEXT_PUBLIC_LOGIN_APPLE=1.
 */
export const LOGIN_GOOGLE = process.env.NEXT_PUBLIC_LOGIN_GOOGLE !== "0";
export const LOGIN_APPLE = process.env.NEXT_PUBLIC_LOGIN_APPLE === "1";
