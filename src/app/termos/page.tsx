import type { Metadata } from "next";
import { MARCA } from "@/config/marca";

export const metadata: Metadata = { title: "Termos de uso" };

export default function Termos() {
  const n = MARCA.nome;
  return (
    <article className="card legal">
      <h1>Termos de uso</h1>
      <p className="muted">Atualizados em 2 de dezembro de 2026.</p>
      <p>Ao usar o {n} ({MARCA.site}) você concorda com estes termos.</p>

      <h2>O que é o {n}</h2>
      <p>O {n} é uma plataforma que liga clientes a profissionais para marcar horários. O {n} não presta os serviços anunciados. Cada profissional é responsável pelo seu serviço, preço, horário e atendimento.</p>

      <h2>Sua conta</h2>
      <ul>
        <li>Cada pessoa tem uma conta, ligada ao seu CPF ou CNPJ. Os dados informados precisam ser verdadeiros.</li>
        <li>Você é responsável por manter sua senha em segurança.</li>
        <li>Podemos suspender contas com dados falsos, uso abusivo ou que prejudiquem outras pessoas.</li>
      </ul>

      <h2>Agendamentos e pagamentos</h2>
      <ul>
        <li>Ao marcar, o cliente se compromete a comparecer ou cancelar com antecedência, seguindo as regras de remarcação do profissional.</li>
        <li>Serviços com preço ou duração "a combinar" ficam pendentes até o profissional confirmar.</li>
        <li>Pagamentos são combinados entre cliente e profissional. O {n} não recebe nem guarda dinheiro, e não responde por reembolsos.</li>
      </ul>

      <h2>Conteúdo dos profissionais</h2>
      <p>O profissional é responsável pelas fotos, textos e preços que publica, e garante que tem direito de usá-los.</p>

      <h2>Disponibilidade</h2>
      <p>Trabalhamos para o site ficar sempre no ar, mas podem acontecer falhas ou pausas para manutenção.</p>

      <h2>Privacidade</h2>
      <p>O uso dos seus dados está explicado na <a href="/privacidade">Política de privacidade</a>.</p>

      <h2>Contato</h2>
      <p>Dúvidas sobre estes termos: <a href={`mailto:${MARCA.contato}`}>{MARCA.contato}</a>.</p>
    </article>
  );
}
