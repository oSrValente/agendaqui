export const FUSO = "America/Sao_Paulo";
export const PRAZO_MIN = 30;
export const MAXPORT = 20;
export const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const DIAS_LONG = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONG = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const ORDEM = [1, 2, 3, 4, 5, 6, 0];
export const CATS = ["Beleza", "Saúde", "Bem-estar", "Pet", "Aulas", "Automotivo", "Fotografia", "Filmagem", "Contabilidade", "Consultoria em marketing"];
export const COLORS = ["#1f5fd1", "#0e8a6a", "#b4532c", "#7a3fc4", "#c2367a", "#2f7f9e", "#8a6d00", "#4b5b6e"];
export const UFN: Record<string, string> = { AC: "Acre", AL: "Alagoas", AM: "Amazonas", AP: "Amapá", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MG: "Minas Gerais", MS: "Mato Grosso do Sul", MT: "Mato Grosso", PA: "Pará", PB: "Paraíba", PE: "Pernambuco", PI: "Piauí", PR: "Paraná", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RO: "Rondônia", RR: "Roraima", RS: "Rio Grande do Sul", SC: "Santa Catarina", SE: "Sergipe", SP: "São Paulo", TO: "Tocantins" };
export const MAPSRE = /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i;
/**
 * Login social. Google fica ligado (para desligar: NEXT_PUBLIC_LOGIN_GOOGLE=0).
 * Apple fica escondido até ser configurado no Supabase; para mostrar: NEXT_PUBLIC_LOGIN_APPLE=1.
 */
export const LOGIN_GOOGLE = process.env.NEXT_PUBLIC_LOGIN_GOOGLE !== "0";
export const LOGIN_APPLE = process.env.NEXT_PUBLIC_LOGIN_APPLE === "1";
