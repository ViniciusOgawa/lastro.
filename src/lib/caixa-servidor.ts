import "server-only";
import { calcularFluxo, type BoletoDoCaixa } from "./caixa";
import { somarDias } from "./meses";
import type { criarClienteServidor } from "./supabase/server";
import { COLUNAS_DA_VENDA, type Venda } from "./vendas";

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

/** Busca no banco o que o fluxo de caixa precisa e faz a conta. */
export async function buscarFluxo(supabase: Cliente, hoje: string, dias: number) {
  const fim = somarDias(hoje, dias - 1);

  const { data: saldo, error: erroSaldo } = await supabase
    .from("saldos")
    .select("dia, valor")
    .lte("dia", hoje)
    .order("dia", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (erroSaldo) return { erro: true as const };

  const partida = saldo?.dia ?? hoje;
  // O crédito vendido até ~40 dias antes ainda pode cair no período.
  const [vendas, pagos, abertos] = await Promise.all([
    supabase
      .from("vendas")
      .select(COLUNAS_DA_VENDA)
      .gte("dia", somarDias(partida, -40))
      .lte("dia", fim),
    supabase
      .from("contas")
      .select("status, valor, valor_pago, vencimento, pago_em")
      .eq("status", "paga")
      .gte("pago_em", partida)
      .lte("pago_em", fim),
    supabase
      .from("contas")
      .select("status, valor, valor_pago, vencimento, pago_em")
      .eq("status", "aberta")
      .lte("vencimento", fim),
  ]);
  if (vendas.error || pagos.error || abertos.error) return { erro: true as const };

  const fluxo = calcularFluxo({
    saldo: saldo ? { dia: saldo.dia, valor: Number(saldo.valor) } : null,
    vendas: (vendas.data ?? []) as unknown as Venda[],
    boletos: [...(pagos.data ?? []), ...(abertos.data ?? [])] as BoletoDoCaixa[],
    hoje,
    inicio: hoje,
    fim,
  });
  return { erro: false as const, ...fluxo, fim };
}
