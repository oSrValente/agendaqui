export type Dia = { ativo: boolean; inicio: string; fim: string; pausaIni: string; pausaFim: string };
export type Horarios = Record<string, Dia>;
export type PagModo = "nenhum" | "parcial" | "integral";
export type Tema = "auto" | "claro" | "escuro";

export type Servico = { id: string; fornecedor_id: string; nome: string; descricao?: string | null; duracao: number; preco: number; a_combinar: boolean; dur_a_combinar: boolean; ordem: number };
export type Foto = { id: string; fornecedor_id: string; url: string; categoria: string; ordem: number };

export type Fornecedor = {
  id: string; dono_id: string; slug: string; nome: string; categoria: string; uf: string; cidade: string;
  endereco: string; descricao: string; telefone: string; foto: string; capa: string; maps_link: string;
  geo_lat: number | null; geo_lng: number | null; horarios: Horarios; bloqueios: string[]; bloqueios_h: BloqueioH[]; agenda_online: boolean; tem_endereco: boolean;
  /** o que aparece na página pública (padrão: tudo) */
  mostrar_local: boolean; mostrar_contato: boolean;
  pag_modo: PagModo; pag_percentual: number; pix: string; recebe_pix: boolean; aceita_cartao?: boolean; repassa_taxas?: boolean; fator_cliente?: number; rem_permite: boolean; rem_horas: number; port_cats: string[];
  categorias: string[]; nota_media: number | null; nota_qtd: number; intervalo: number; intervalo_auto?: boolean; dur_min: number;
  servicos: Servico[]; portfolio: Foto[];
};

export type Perfil = {
  id: string; nome: string; profissao: string; uf: string; cidade: string; telefone: string; email: string;
  foto: string; tema: Tema; login: string;
  /** nota como cliente (média das notas dos profissionais, anônima) */
  nota_cliente?: { media: number; qtd: number } | null;
};
export type PerfilPrivado = { id: string; cpf: string; nascimento: string | null };

export type Status = "ativa" | "pendente" | "cancelada" | "expirada";
export type Reserva = {
  id: string; fornecedor_id: string; cliente_id: string | null; avulso_nome: string | null; avulso_tel: string | null;
  servico_id: string | null; servico: string; duracao: number; preco: number; a_combinar: boolean; dur_a_combinar: boolean;
  itens: { id: string; nome: string; duracao: number; preco: number; a_combinar: boolean; dur_a_combinar: boolean; qtd?: number }[]; data: string; hora: string; status: Status;
  exigido: number; pago: number; expira_em: string | null; cancelado_por: string | null; criado_em: string;
  devolver?: boolean; devolvido_em?: string | null;
  gcal_cliente: boolean; gcal_fornecedor: boolean;
};
export type Ocupado = { reserva_id: string; fornecedor_id: string; data: string; hora: string; duracao: number };

/** horário bloqueado num dia (ex.: 10/12 das 14:00 às 16:00) */
export type BloqueioH = { data: string; de: string; ate: string };

/** avaliação que o cliente deu a um atendimento */
export type Avaliacao = { id: string; reserva_id: string; fornecedor_id: string; cliente_id: string | null; nota: number; comentario: string; criado_em: string; editado_em: string | null };
/** nota que o profissional deu ao cliente num atendimento (só ele vê que foi ele) */
export type AvaliacaoCliente = { id: string; reserva_id: string; fornecedor_id: string; cliente_id: string; nota: number; criado_em: string; editado_em: string | null };
