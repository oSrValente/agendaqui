import type { Metadata } from "next";
import { MARCA } from "@/config/marca";

export const metadata: Metadata = { title: "Política de privacidade" };

export default function Privacidade() {
  const n = MARCA.nome;
  return (
    <article className="card legal">
      <h1>Política de privacidade</h1>
      <p className="muted">Atualizada em 15 de dezembro de 2026.</p>
      <p>Esta página explica quais dados o {n} ({MARCA.site}) guarda, para que usa e quais são os seus direitos, de acordo com a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>

      <h2>Quais dados guardamos</h2>
      <ul>
        <li><b>Conta:</b> nome, e-mail, telefone (WhatsApp), CPF ou CNPJ, data de nascimento, estado e cidade.</li>
        <li><b>Login com Google:</b> se você entrar com o Google, recebemos apenas seu nome, e-mail e foto de perfil. Não temos acesso à sua senha do Google, nem a seus e-mails, arquivos ou agenda.</li>
        <li><b>Profissionais:</b> nome do negócio, categorias, descrição, endereço, link de mapa, fotos, serviços, preços, horários e formas de pagamento.</li>
        <li><b>Agendamentos:</b> serviço, data, hora, valor, situação do pagamento e os nomes de quem marcou e de quem atende.</li>
      </ul>

      <h2>Para que usamos</h2>
      <ul>
        <li>Criar e proteger sua conta.</li>
        <li>Mostrar os profissionais na busca e permitir marcar, remarcar e cancelar horários.</li>
        <li>Mostrar a cada parte do agendamento os dados de contato da outra, para que possam conversar.</li>
        <li>Evitar contas duplicadas e fraudes (por isso pedimos CPF ou CNPJ).</li>
      </ul>
      <p>Não vendemos seus dados e não usamos seus dados para publicidade.</p>

      <h2>Quem vê o quê</h2>
      <ul>
        <li>Visitantes sem conta veem só o nome do profissional, os serviços, a cidade e o estado. Telefone e endereço completo ficam escondidos.</li>
        <li>O profissional vê os dados de contato dos clientes que marcaram com ele.</li>
        <li>CPF, CNPJ e data de nascimento nunca aparecem para outras pessoas.</li>
      </ul>

      <h2>Onde os dados ficam</h2>
      <p>Os dados ficam guardados no Supabase, em servidores em São Paulo, e o site é servido pela Vercel. Os dois só processam os dados para fazer o {n} funcionar. As conexões são protegidas (HTTPS).</p>
      <p>Quando o cliente paga pelo site, nome, e-mail, CPF e o valor do agendamento são enviados ao Mercado Pago, que processa o pagamento. Os dados do cartão são digitados direto no Mercado Pago e não passam pelo {n}.</p>

      <h2>Seus direitos</h2>
      <p>Você pode ver e corrigir seus dados na página Perfil. Também pode pedir uma cópia dos seus dados ou a exclusão da sua conta escrevendo para <a href={`mailto:${MARCA.contato}`}>{MARCA.contato}</a>. Respondemos em até 15 dias. Alguns registros de agendamentos podem ser mantidos pelo tempo exigido por lei.</p>

      <h2>Cookies</h2>
      <p>Usamos apenas os cookies necessários para manter você conectado. Não usamos cookies de propaganda.</p>

      <h2>Mudanças</h2>
      <p>Se esta política mudar, a data no topo será atualizada. Dúvidas: <a href={`mailto:${MARCA.contato}`}>{MARCA.contato}</a>.</p>
    </article>
  );
}
