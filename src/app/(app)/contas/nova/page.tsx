import type { Metadata } from "next";
import Link from "next/link";
import { nomeDaConta } from "@/componentes/tabela-de-contas";
import {
  dataValida,
  formatarData,
  formatarMoeda,
  hoje,
} from "@/lib/formato";
import { leituraPorFotoAtiva } from "@/lib/ia";
import { chaveMes, lerMes } from "@/lib/meses";
import { criarClienteServidor } from "@/lib/supabase/server";
import { buscarUltimosLancados } from "@/lib/ultimos";
import { exigirUsuario } from "@/lib/usuario";
import { FormularioConta } from "./formulario";

export const metadata: Metadata = { title: "Lançar boleto" };

const primeiro = (valor: string | string[] | undefined) =>
  Array.isArray(valor) ? valor[0] : valor;

export default async function PaginaNovaConta({
  searchParams,
}: PageProps<"/contas/nova">) {
  await exigirUsuario();
  const parametros = await searchParams;
  const salva = primeiro(parametros.salva);

  // O mês dos boletos vem do endereço: da tela do mês, do boleto anterior ao
  // lançar o próximo, ou de um vencimento completo (links antigos). Sem
  // nada, usa o mês de hoje.
  const vencimento = primeiro(parametros.vencimento);
  const temVencimento = typeof vencimento === "string" && dataValida(vencimento);
  const mes = chaveMes(
    lerMes(
      temVencimento ? vencimento.slice(0, 7) : primeiro(parametros.mes),
      hoje(),
    ),
  );
  const diaPedido = temVencimento
    ? Number(vencimento.slice(8, 10))
    : Number(primeiro(parametros.dia));
  const diaInicial =
    Number.isInteger(diaPedido) && diaPedido >= 1 && diaPedido <= 31
      ? String(diaPedido)
      : "";

  const supabase = await criarClienteServidor();
  const [{ data: beneficiarios }, { boletos: ultimos }] = await Promise.all([
    supabase
      .from("favorecidos")
      .select("nome")
      .eq("ativo", true)
      .order("nome"),
    buscarUltimosLancados(supabase, 5),
  ]);

  return (
    <div className="pagina-estreita">
      <div className="pagina-titulo">
        <h1>Lançar boleto</h1>
      </div>

      {salva && (
        <p className="aviso aviso-sucesso aviso-temporario espaco-abaixo" role="status">
          Boleto salvo. Pode lançar o próximo.
        </p>
      )}

      {/* A chave muda a cada boleto salvo, para o formulário recomeçar vazio. */}
      <FormularioConta
        key={salva ?? "novo"}
        mesInicial={mes}
        diaInicial={diaInicial}
        hoje={hoje()}
        leFoto={leituraPorFotoAtiva()}
        beneficiarios={(beneficiarios ?? []).map((b) => b.nome)}
      />

      {ultimos.length > 0 && (
        <section className="caixa espaco-acima">
          <div className="caixa-cabecalho lista-cabecalho">
            <span>Últimos lançados</span>
            <Link href="/contas">Ver todos</Link>
          </div>
          <table className="tabela tabela-cartoes">
            <thead>
              <tr>
                <th>Vence</th>
                <th>Beneficiário</th>
                <th className="direita">Valor</th>
                <th className="direita">Ações</th>
              </tr>
            </thead>
            <tbody>
              {ultimos.map((boleto) => (
                <tr key={boleto.id}>
                  <td className="numero c-vence" data-rotulo="Vence">
                    {formatarData(boleto.vencimento)}
                  </td>
                  <td className="larga c-conta">{nomeDaConta(boleto)}</td>
                  <td className="direita numero c-valor">
                    {formatarMoeda(Number(boleto.valor))}
                  </td>
                  <td className="c-acoes">
                    <div className="acoes-linha">
                      <Link
                        href={`/contas/${boleto.id}?volta=ultimos`}
                        className="botao botao-pequeno"
                      >
                        Editar
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
