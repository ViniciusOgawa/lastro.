import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import {
  itensDaPagina,
  lerPagina,
  Paginacao,
} from "@/componentes/paginacao";
import {
  COLUNAS_DA_CONTA as COLUNAS,
  pluralDeContas as plural,
  somarContas as somar,
  TabelaDeContas,
  type Conta,
} from "@/componentes/tabela-de-contas";
import {
  formatarData,
  formatarMoeda,
  formatarMoedaCurta,
  hoje,
} from "@/lib/formato";
import {
  chaveMes,
  dataDoDia,
  deslocarMes,
  diasNoMes,
  lerMes,
  nomeMes,
  semanasDoMes,
} from "@/lib/meses";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const primeiro = (valor: string | string[] | undefined) =>
  Array.isArray(valor) ? valor[0] : valor;

export default async function PaginaDoMes({ searchParams }: PageProps<"/mes">) {
  await exigirUsuario();
  const parametros = await searchParams;

  const dataDeHoje = hoje();
  const mesAtual = lerMes(undefined, dataDeHoje);
  const mes = lerMes(primeiro(parametros.mes), dataDeHoje);
  const chave = chaveMes(mes);
  const vendoMesAtual = chave === chaveMes(mesAtual);

  const diaPedido = Number(primeiro(parametros.dia));
  const diaSelecionado =
    Number.isInteger(diaPedido) && diaPedido >= 1 && diaPedido <= diasNoMes(mes)
      ? diaPedido
      : null;

  const supabase = await criarClienteServidor();

  const [doMes, antigas] = await Promise.all([
    supabase
      .from("contas")
      .select(COLUNAS)
      .neq("status", "cancelada")
      .gte("vencimento", dataDoDia(mes, 1))
      .lte("vencimento", dataDoDia(mes, diasNoMes(mes)))
      .order("vencimento")
      .order("criado_em"),
    // Contas em aberto de meses passados: não podem sumir quando o mês vira.
    supabase
      .from("contas")
      .select(COLUNAS)
      .eq("status", "aberta")
      .lt("vencimento", dataDoDia(mesAtual, 1))
      .order("vencimento")
      .order("criado_em"),
  ]);

  const erro = doMes.error ?? antigas.error;
  const contas = (doMes.data ?? []) as unknown as Conta[];
  const atrasadasAntigas = (antigas.data ?? []) as unknown as Conta[];

  const abertas = contas.filter((conta) => conta.status === "aberta");
  const pagas = contas.filter((conta) => conta.status === "paga");

  const porDia = new Map<number, Conta[]>();
  for (const conta of contas) {
    const dia = Number(conta.vencimento.slice(8, 10));
    porDia.set(dia, [...(porDia.get(dia) ?? []), conta]);
  }

  const listadas = diaSelecionado
    ? (porDia.get(diaSelecionado) ?? [])
    : contas;
  const enderecoDoMes = `/mes?mes=${chave}`;
  const pagina = lerPagina(primeiro(parametros.pagina), listadas.length);
  const enderecoDaPagina = (numero: number) =>
    `${enderecoDoMes}${diaSelecionado ? `&dia=${diaSelecionado}` : ""}${
      numero > 1 ? `&pagina=${numero}` : ""
    }`;
  // Leva o mês visto (e o dia aberto, se houver) para o lançamento.
  const lancar = `/contas/nova?mes=${chave}${
    diaSelecionado ? `&dia=${diaSelecionado}` : ""
  }`;

  return (
    <>
      <div className="pagina-titulo">
        <div className="mes-navegacao">
          <Link
            href={`/mes?mes=${chaveMes(deslocarMes(mes, -1))}`}
            className="botao"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="icone" aria-hidden />
          </Link>
          <h1>{nomeMes(mes)}</h1>
          <Link
            href={`/mes?mes=${chaveMes(deslocarMes(mes, 1))}`}
            className="botao"
            aria-label="Próximo mês"
          >
            <ChevronRight className="icone" aria-hidden />
          </Link>
          {!vendoMesAtual && (
            <Link href="/mes" className="botao">
              Voltar para hoje
            </Link>
          )}
        </div>
        <Link href={lancar} className="botao botao-principal">
          <Plus className="icone" aria-hidden />
          Lançar boleto
        </Link>
      </div>

      {erro && (
        <p className="aviso aviso-erro espaco-abaixo" role="alert">
          Não foi possível carregar as contas.
        </p>
      )}

      <dl className="resumo">
        <div className="caixa resumo-item">
          <dt>Total do mês</dt>
          <dd className="numero">{formatarMoeda(somar(contas))}</dd>
          <dd className="resumo-detalhe">{plural(contas.length)}</dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Já pago</dt>
          <dd className="numero sucesso">{formatarMoeda(somar(pagas))}</dd>
          <dd className="resumo-detalhe">
            {plural(pagas.length)}
            {contas.length > 0 &&
              ` · ${Math.round((somar(pagas) / somar(contas)) * 100)}% do mês`}
          </dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Falta pagar</dt>
          <dd className="numero">{formatarMoeda(somar(abertas))}</dd>
          <dd className="resumo-detalhe">{plural(abertas.length)}</dd>
        </div>
      </dl>

      {vendoMesAtual && atrasadasAntigas.length > 0 && (
        <section className="caixa caixa-perigo espaco-abaixo">
          <div className="caixa-cabecalho">
            Atrasadas de meses anteriores: {plural(atrasadasAntigas.length)},{" "}
            <span className="numero">
              {formatarMoeda(somar(atrasadasAntigas))}
            </span>
          </div>
          <TabelaDeContas
            contas={atrasadasAntigas}
            dataDeHoje={dataDeHoje}
            comAno
            somenteAbertas
          />
        </section>
      )}

      <div className="mes-grade">
        {/* A chave muda com o mês: o calendário é refeito e os dias entram de novo. */}
        <section
          key={chave}
          className="caixa calendario"
          aria-label="Calendário do mês"
        >
          <div className="calendario-semana calendario-cabecalho">
            {DIAS_DA_SEMANA.map((nome) => (
              <span key={nome}>{nome}</span>
            ))}
          </div>
          {semanasDoMes(mes).map((semana, indice) => (
            <div key={indice} className="calendario-semana">
              {semana.map((dia, posicao) =>
                dia === null ? (
                  <span
                    key={posicao}
                    className="dia dia-vazio"
                    style={ordemNaCascata(indice, posicao)}
                  />
                ) : (
                  <DiaDoCalendario
                    key={posicao}
                    estilo={ordemNaCascata(indice, posicao)}
                    dia={dia}
                    data={dataDoDia(mes, dia)}
                    dataDeHoje={dataDeHoje}
                    contas={porDia.get(dia) ?? []}
                    selecionado={dia === diaSelecionado}
                    href={
                      dia === diaSelecionado
                        ? enderecoDoMes
                        : `${enderecoDoMes}&dia=${dia}`
                    }
                  />
                ),
              )}
            </div>
          ))}
        </section>

        <section className="caixa">
          <div className="caixa-cabecalho lista-cabecalho">
            {diaSelecionado ? (
              <>
                <span>
                  Boletos do dia{" "}
                  {formatarData(dataDoDia(mes, diaSelecionado))}
                </span>
                <Link href={enderecoDoMes}>Ver o mês inteiro</Link>
              </>
            ) : (
              <span>Boletos do mês</span>
            )}
          </div>

          {listadas.length === 0 ? (
            <div className="vazio">
              <h2>
                {diaSelecionado
                  ? "Nenhum boleto neste dia"
                  : "Nenhum boleto neste mês"}
              </h2>
              <p>
                Use o botão Lançar boleto para registrar um boleto.
              </p>
            </div>
          ) : (
            <>
              <TabelaDeContas
                contas={itensDaPagina(listadas, pagina)}
                dataDeHoje={dataDeHoje}
              />
              <Paginacao
                pagina={pagina}
                total={listadas.length}
                endereco={enderecoDaPagina}
              />
            </>
          )}
        </section>
      </div>
    </>
  );
}

/** Atraso de cada dia na entrada em cascata, da primeira semana à última. */
function ordemNaCascata(semana: number, posicao: number) {
  return { "--ordem": semana * 7 + posicao } as React.CSSProperties;
}

function DiaDoCalendario({
  estilo,
  dia,
  data,
  dataDeHoje,
  contas,
  selecionado,
  href,
}: {
  estilo: React.CSSProperties;
  dia: number;
  data: string;
  dataDeHoje: string;
  contas: Conta[];
  selecionado: boolean;
  href: string;
}) {
  const abertas = contas.filter((conta) => conta.status === "aberta");
  const situacao =
    contas.length === 0
      ? ""
      : abertas.length === 0
        ? "dia-pago"
        : data < dataDeHoje
          ? "dia-atrasado"
          : "dia-aberto";

  const descricao =
    contas.length === 0
      ? "sem contas"
      : abertas.length === 0
        ? `${plural(contas.length)}, tudo pago`
        : `${plural(abertas.length)} em aberto, ${formatarMoeda(somar(abertas))}`;

  return (
    <Link
      href={href}
      className={`dia ${situacao} ${data === dataDeHoje ? "dia-hoje" : ""}`}
      style={estilo}
      aria-current={selecionado ? "date" : undefined}
      aria-label={`Dia ${dia}: ${descricao}`}
      scroll={false}
    >
      <span className="dia-numero">{dia}</span>
      {contas.length > 0 && (
        <span className="dia-info numero">
          {abertas.length === 0 ? (
            "Pago"
          ) : (
            <>
              {formatarMoedaCurta(somar(abertas))}
              <small>{plural(abertas.length)}</small>
            </>
          )}
        </span>
      )}
    </Link>
  );
}

