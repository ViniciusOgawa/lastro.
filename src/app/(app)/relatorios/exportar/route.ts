import { formatarLinha } from "@/lib/boleto";
import { baixarCsv, dataBr, montarCsv } from "@/lib/csv";
import { hoje } from "@/lib/formato";
import { lerTipoDePeriodo, montarPeriodo } from "@/lib/periodos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";

type Boleto = {
  vencimento: string;
  valor: number;
  status: "aberta" | "paga";
  pago_em: string | null;
  valor_pago: number | null;
  codigo_barras: string | null;
  descricao: string;
  favorecido: { nome: string } | null;
};

/** Planilha dos boletos do período, um por linha, para o contador. */
export async function GET(requisicao: Request) {
  await exigirUsuario();
  const busca = new URL(requisicao.url).searchParams;
  const dataDeHoje = hoje();
  const tipo = lerTipoDePeriodo(busca.get("periodo") ?? undefined);
  const periodo = montarPeriodo(tipo, busca.get("data") ?? undefined, dataDeHoje);

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("contas")
    .select("vencimento, valor, status, pago_em, valor_pago, codigo_barras, descricao, favorecido:favorecidos(nome)")
    .neq("status", "cancelada")
    .gte("vencimento", periodo.inicio)
    .lte("vencimento", periodo.fim)
    .order("vencimento");
  if (error) return new Response("Não foi possível gerar a planilha.", { status: 500 });

  const boletos = (data ?? []) as unknown as Boleto[];
  const situacao = (b: Boleto) =>
    b.status === "paga" ? "Pago" : b.vencimento < dataDeHoje ? "Atrasado" : "A vencer";

  const csv = montarCsv([
    ["Vencimento", "Beneficiário", "Valor", "Situação", "Pago em", "Valor pago", "Linha digitável"],
    ...boletos.map((b) => [
      dataBr(b.vencimento),
      b.favorecido?.nome ?? b.descricao,
      Number(b.valor),
      situacao(b),
      dataBr(b.pago_em),
      b.valor_pago === null ? null : Number(b.valor_pago),
      b.codigo_barras ? formatarLinha(b.codigo_barras) : "",
    ]),
  ]);
  return baixarCsv(`boletos-${periodo.inicio}-a-${periodo.fim}.csv`, csv);
}
