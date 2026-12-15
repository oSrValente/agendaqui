import type { Metadata } from "next";
import { MARCA } from "@/config/marca";

export const metadata: Metadata = { title: "Termos de uso" };

export default function Termos() {
  const n = MARCA.nome;
  return (
    <article className="card legal">
      <h1>Termos de uso</h1>
      <p className="muted">Atualizados em 15 de dezembro de 2026.</p>
      <p>Ao usar o {n} ({MARCA.site}) você concorda com estes termos.</p>

      <h2>O que é o {n}</h2>
      <p>O {n} é uma plataforma que liga clientes a profissionais para marcar horários. O {n} não presta os serviços anunciados. Cada profissional é responsável pelo seu serviço, preço, horário e atendimento.</p>

      <h2>Sua conta</h2>
      <ul>
        <li>Cada pessoa tem uma conta, ligada ao seu CPF ou CNPJ. Os dados informados precisam ser verdadeiros.</li>
        <li>Você é responsável por manter sua senha em segurança.</li>
        <li>Podemos suspender contas com dados falsos, uso abusivo ou que prejudiquem outras pessoas.</li>
      </ul>

      <h2>Agendamentos</h2>
      <ul>
        <li>Ao marcar, o cliente se compromete a comparecer ou cancelar com antecedência, seguindo as regras de remarcação do profissional.</li>
        <li>Para agendar pelo site, o cliente paga antes um sinal ou o valor total, conforme a regra do profissional. Se o pagamento não for feito no prazo mostrado na tela, o horário é liberado.</li>
        <li>O restante do valor, quando houver, é pago direto ao profissional, no local.</li>
      </ul>

      <h2>Pagamentos</h2>
      <ul>
        <li>O profissional escolhe se aceita só Pix ou Pix e cartão.</li>
        <li>O profissional pode repassar ao cliente as taxas do Mercado Pago e do {n}. Nesse caso, as taxas são somadas ao valor pago pelo site e o cliente vê o valor delas antes de pagar.</li>
        <li>Os pagamentos pelo site (Pix ou cartão) são processados pelo Mercado Pago e caem na conta Mercado Pago do próprio profissional. O {n} não guarda dados de cartão.</li>
        <li>As tarifas do Mercado Pago são cobradas pelo Mercado Pago, na conta do profissional, conforme as condições da conta dele.</li>
        <li>Pelo uso da plataforma, o {n} cobra do profissional uma taxa de 1,01% do valor total de cada agendamento pago pelo site. A taxa é descontada automaticamente do pagamento recebido.</li>
      </ul>

      <h2>Cancelamentos e devoluções</h2>
      <ul>
        <li>Se o profissional cancelar, o cliente recebe de volta tudo o que pagou pelo site.</li>
        <li>Se o cliente cancelar com a antecedência de remarcação definida pelo profissional (por exemplo, 24 horas antes), recebe de volta tudo o que pagou pelo site.</li>
        <li>Se o cliente cancelar depois desse prazo, ou não comparecer, o valor pago fica com o profissional.</li>
        <li>A devolução é feita pelo Mercado Pago, pelo mesmo meio do pagamento: no Pix, volta para a conta de origem; no cartão, aparece como estorno na fatura, no prazo do banco emissor.</li>
        <li>O profissional precisa manter saldo na conta Mercado Pago para as devoluções. Outros acertos (serviço não prestado, problemas no atendimento) são resolvidos entre cliente e profissional.</li>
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
