import { buscarFluxo } from "@/lib/caixa-servidor";
import { baixarCsv, dataBr, montarCsv } from "@/lib/csv";
import { hoje } from "@/lib/formato";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";

/** Planilha do fluxo de caixa, dia a dia. */
export async function GET(requisicao: Request) {
  await exigirUsuario();
  const pedido = Number(new URL(requisicao.url).searchParams.get("dias"));
  const dias = [30, 60, 90].includes(pedido) ? pedido : 30;
  const dataDeHoje = hoje();

  const supabase = await criarClienteServidor();
  const fluxo = await buscarFluxo(supabase, dataDeHoje, dias);
  if (fluxo.erro) return new Response("Não foi possível calcular o caixa.", { status: 500 });

  const csv = montarCsv([
    ["Dia", "Dinheiro e Pix", "Débito", "Crédito", "Entradas", "Boletos", "Saídas", "Saldo no início", "Saldo no fim"],
    ...fluxo.dias.map((d) => [
      dataBr(d.dia),
      d.dinheiroPix,
      d.debito,
      d.credito,
      d.entradas,
      String(d.boletos),
      d.saidas,
      d.saldoInicial,
      d.saldoFinal,
    ]),
  ]);
  return baixarCsv(`fluxo-de-caixa-${dataDeHoje}-${dias}-dias.csv`, csv);
}
