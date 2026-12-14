import Link from "next/link";
import { CalendarDays, ListChecks, Plus } from "lucide-react";
import {
  COLUNAS_DA_CONTA,
  pluralDeContas,
  somarContas,
  TabelaDeContas,
  type Conta,
} from "@/componentes/tabela-de-contas";
import { formatarData, formatarMoeda, hoje } from "@/lib/formato";
import {
  dataDoDia,
  deslocarMes,
  diasNoMes,
  lerMes,
  nomeMes,
  somarDias,
} from "@/lib/meses";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";
import { COLUNAS_DA_VENDA, totalDaVenda, type Venda } from "@/lib/vendas";

/** Quantos dias à frente entram em "Próximos dias". */
const DIAS_A_FRENTE = 7;

export default async function PaginaInicial() {
  const usuario = await exigirUsuario();
  const dataDeHoje = hoje();
  const limite = somarDias(dataDeHoje, DIAS_A_FRENTE);

  const supabase = await criarClienteServidor();

  // Mesmo trecho do mês anterior, para comparar: de 1/11 a 14/11 se hoje é
  // 14/12. Em mês mais curto, vai até o último dia dele.
  const mesAnterior = deslocarMes(lerMes(undefined, dataDeHoje), -1);
  const fimAnterior = dataDoDia(
    mesAnterior,
    Math.min(Number(dataDeHoje.slice(8, 10)), diasNoMes(mesAnterior)),
  );

  const [{ data, error }, doMes, doMesAnterior] = await Promise.all([
    supabase
      .from("contas")
      .select(COLUNAS_DA_CONTA)
      .eq("status", "aberta")
      .lte("vencimento", limite)
      .order("vencimento")
      .order("criado_em"),
    supabase
      .from("vendas")
      .select(COLUNAS_DA_VENDA)
      .gte("dia", `${dataDeHoje.slice(0, 7)}-01`)
      .lte("dia", dataDeHoje),
    supabase
      .from("vendas")
      .select(COLUNAS_DA_VENDA)
      .gte("dia", dataDoDia(mesAnterior, 1))
      .lte("dia", fimAnterior),
  ]);

  const vendas = (doMes.data ?? []) as unknown as Venda[];
  const vendasDoMes = vendas.reduce((soma, v) => soma + totalDaVenda(v), 0);
  const vendaDeHoje = vendas.find((venda) => venda.dia === dataDeHoje);
  const vendasAntes = ((doMesAnterior.data ?? []) as unknown as Venda[]).reduce(
    (soma, v) => soma + totalDaVenda(v),
    0,
  );
  const variacao =
    vendasAntes > 0
      ? Math.round(((vendasDoMes - vendasAntes) / vendasAntes) * 100)
      : null;
  const nomeAnterior = nomeMes(mesAnterior).split(" ")[0].toLowerCase();

  const contas = (data ?? []) as unknown as Conta[];
  const atrasadas = contas.filter((conta) => conta.vencimento < dataDeHoje);
  const deHoje = contas.filter((conta) => conta.vencimento === dataDeHoje);
  const proximas = contas.filter((conta) => conta.vencimento > dataDeHoje);

  return (
    <>
      <div className="pagina-titulo">
        <div>
          <span className="sobretitulo">Visão geral</span>
          <h1>Olá, {usuario.nome}</h1>
          <p className="suave">Hoje é {formatarData(dataDeHoje)}.</p>
        </div>
        <div className="form-linha">
          <Link href="/contas" className="botao">
            <ListChecks className="icone" aria-hidden />
            Últimos lançados
          </Link>
          <Link href="/mes" className="botao">
            <CalendarDays className="icone" aria-hidden />
            Ver o mês
          </Link>
          <Link href="/contas/nova" className="botao botao-principal">
            <Plus className="icone" aria-hidden />
            Lançar boleto
          </Link>
        </div>
      </div>

      {error && (
        <p className="aviso aviso-erro espaco-abaixo" role="alert">
          Não foi possível carregar os boletos.
        </p>
      )}

      <dl className="resumo">
        <div className="caixa resumo-item">
          <dt>Atrasadas</dt>
          <dd className={`numero ${atrasadas.length ? "perigo" : ""}`}>
            {formatarMoeda(somarContas(atrasadas))}
          </dd>
          <dd className="resumo-detalhe">{pluralDeContas(atrasadas.length)}</dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Vencem hoje</dt>
          <dd className="numero">{formatarMoeda(somarContas(deHoje))}</dd>
          <dd className="resumo-detalhe">{pluralDeContas(deHoje.length)}</dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Próximos {DIAS_A_FRENTE} dias</dt>
          <dd className="numero">{formatarMoeda(somarContas(proximas))}</dd>
          <dd className="resumo-detalhe">{pluralDeContas(proximas.length)}</dd>
        </div>
      </dl>

      {!doMes.error && (
        <>
          <div className="resumo-titulo">
            <h2>Vendas</h2>
            <Link href="/vendas" className="botao">
              <Plus className="icone" aria-hidden />
              Lançar vendas
            </Link>
          </div>
          <dl className="resumo">
            <div className="caixa resumo-item">
              <dt>Hoje</dt>
              <dd className="numero">
                {formatarMoeda(vendaDeHoje ? totalDaVenda(vendaDeHoje) : 0)}
              </dd>
              <dd className="resumo-detalhe">
                {!vendaDeHoje
                  ? "ainda não lançadas"
                  : vendaDeHoje.fechado
                    ? "fechado"
                    : "lançadas"}
              </dd>
            </div>
            <div className="caixa resumo-item">
              <dt>Neste mês</dt>
              <dd className="numero">{formatarMoeda(vendasDoMes)}</dd>
              <dd
                className={`resumo-detalhe ${
                  variacao === null ? "" : variacao >= 0 ? "sucesso" : "perigo"
                }`}
              >
                {variacao === null
                  ? `sem vendas no mesmo período de ${nomeAnterior}`
                  : `${variacao > 0 ? "+" : ""}${variacao}% sobre o mesmo período de ${nomeAnterior}`}
              </dd>
            </div>
          </dl>
        </>
      )}

      {!error && contas.length === 0 && (
        <section className="caixa vazio">
          <h2>Tudo em dia</h2>
          <p>
            Não há boletos atrasados nem vencendo até{" "}
            {formatarData(limite)}.
          </p>
        </section>
      )}

      {atrasadas.length > 0 && (
        <section className="caixa caixa-perigo espaco-abaixo">
          <div className="caixa-cabecalho">Atrasadas</div>
          <TabelaDeContas
            contas={atrasadas}
            dataDeHoje={dataDeHoje}
            comAno
            somenteAbertas
          />
        </section>
      )}

      {deHoje.length > 0 && (
        <section className="caixa caixa-atencao espaco-abaixo">
          <div className="caixa-cabecalho">Vencem hoje</div>
          <TabelaDeContas
            contas={deHoje}
            dataDeHoje={dataDeHoje}
            somenteAbertas
          />
        </section>
      )}

      {proximas.length > 0 && (
        <section className="caixa espaco-abaixo">
          <div className="caixa-cabecalho">
            Próximos {DIAS_A_FRENTE} dias, até {formatarData(limite)}
          </div>
          <TabelaDeContas
            contas={proximas}
            dataDeHoje={dataDeHoje}
            somenteAbertas
          />
        </section>
      )}
    </>
  );
}
