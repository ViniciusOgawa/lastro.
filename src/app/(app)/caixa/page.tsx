import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { BotaoImprimir } from "@/componentes/botao-imprimir";
import { PRAZO_DO_CREDITO, type DiaDoCaixa } from "@/lib/caixa";
import { buscarFluxo } from "@/lib/caixa-servidor";
import { formatarData, formatarDiaMes, formatarMoeda, hoje } from "@/lib/formato";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";
import { CampoSaldo } from "./campo-saldo";

export const metadata: Metadata = { title: "Caixa" };

const PERIODOS = [30, 60, 90];

const diaDaSemana = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  timeZone: "UTC",
});
const nomeDoDia = (dia: string) =>
  diaDaSemana.format(new Date(`${dia}T00:00:00Z`)).replace(".", "");

export default async function PaginaCaixa({ searchParams }: PageProps<"/caixa">) {
  await exigirUsuario();
  const pedido = Number((await searchParams).dias);
  const dias = PERIODOS.includes(pedido) ? pedido : 30;
  const dataDeHoje = hoje();

  const supabase = await criarClienteServidor();
  const fluxo = await buscarFluxo(supabase, dataDeHoje, dias);

  if (fluxo.erro) {
    return (
      <>
        <div className="pagina-titulo">
          <h1>Caixa</h1>
        </div>
        <p className="aviso aviso-erro" role="alert">
          Não foi possível calcular o caixa. Se é a primeira vez, confira se a
          migração 0005 foi rodada no Supabase.
        </p>
      </>
    );
  }

  const lista = fluxo.dias;
  const saldoHoje = lista[0]?.saldoInicial ?? 0;
  const menor = lista.reduce<DiaDoCaixa | null>(
    (atual, dia) => (!atual || dia.saldoFinal < atual.saldoFinal ? dia : atual),
    null,
  );
  const saldoFinal = lista.at(-1)?.saldoFinal ?? saldoHoje;
  const noVermelho = lista.filter((dia) => dia.saldoFinal < 0);
  const comMovimento = lista.filter((dia) => dia.entradas || dia.saidas);
  const totalEntradas = lista.reduce((s, d) => s + d.entradas, 0);
  const totalSaidas = lista.reduce((s, d) => s + d.saidas, 0);
  const informadoHoje = fluxo.saldoInformado?.dia === dataDeHoje;

  return (
    <>
      <div className="pagina-titulo">
        <div>
          <span className="sobretitulo">Fluxo de caixa</span>
          <h1>Próximos {dias} dias</h1>
        </div>
        <div className="form-linha nao-imprimir">
          <nav className="seletor" aria-label="Período">
            {PERIODOS.map((n) => (
              <Link
                key={n}
                href={`/caixa?dias=${n}`}
                className="seletor-item"
                aria-current={n === dias ? "page" : undefined}
              >
                {n} dias
              </Link>
            ))}
          </nav>
          <a href={`/caixa/exportar?dias=${dias}`} className="botao" download>
            <Download className="icone" aria-hidden />
            Excel
          </a>
          <BotaoImprimir />
        </div>
      </div>

      {!fluxo.saldoInformado && (
        <p className="aviso aviso-atencao espaco-abaixo" role="status">
          Informe o saldo de hoje para a projeção ficar certa. Sem ele, a conta
          parte de zero e mostra só o que entra e sai.
        </p>
      )}

      <section className="caixa caixa-corpo espaco-abaixo nao-imprimir">
        <CampoSaldo
          key={fluxo.saldoInformado?.dia ?? "sem-saldo"}
          atual={informadoHoje ? fluxo.saldoInformado!.valor : null}
        />
        <p className="suave saldo-origem">
          {fluxo.saldoInformado
            ? informadoHoje
              ? "Saldo de hoje já informado. Pode corrigir quando quiser."
              : `Último saldo informado: ${formatarMoeda(fluxo.saldoInformado.valor)} em ${formatarData(fluxo.saldoInformado.dia)}. A conta parte dele, somando o que entrou e saiu desde então.`
            : "Ainda não há saldo informado: a projeção parte de zero."}
        </p>
      </section>

      <dl className="resumo">
        <div className="caixa resumo-item">
          <dt>Saldo hoje</dt>
          <dd className={`numero ${saldoHoje < 0 ? "perigo" : ""}`}>
            {formatarMoeda(saldoHoje)}
          </dd>
          <dd className="resumo-detalhe">no início do dia</dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Menor saldo</dt>
          <dd className={`numero ${menor && menor.saldoFinal < 0 ? "perigo" : ""}`}>
            {formatarMoeda(menor?.saldoFinal ?? saldoHoje)}
          </dd>
          <dd className="resumo-detalhe">
            {menor ? `em ${formatarData(menor.dia)}` : "sem movimento"}
          </dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Saldo em {dias} dias</dt>
          <dd className={`numero ${saldoFinal < 0 ? "perigo" : ""}`}>
            {formatarMoeda(saldoFinal)}
          </dd>
          <dd className="resumo-detalhe">
            +{formatarMoeda(totalEntradas)} / −{formatarMoeda(totalSaidas)}
          </dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Dias no vermelho</dt>
          <dd className={`numero ${noVermelho.length ? "perigo" : ""}`}>
            {noVermelho.length}
          </dd>
          <dd className="resumo-detalhe">
            {noVermelho.length
              ? `a partir de ${formatarData(noVermelho[0].dia)}`
              : "nenhum no período"}
          </dd>
        </div>
      </dl>

      <section className="caixa espaco-abaixo">
        <div className="caixa-cabecalho lista-cabecalho">
          <span>Saldo dia a dia</span>
          <ul className="legenda" aria-label="Legenda">
            <li>
              <span className="amostra amostra-positivo" aria-hidden />
              Positivo
            </li>
            <li>
              <span className="amostra amostra-atrasado" aria-hidden />
              No vermelho
            </li>
          </ul>
        </div>
        <div className="caixa-corpo">
          <GraficoDoSaldo dias={lista} />
        </div>
      </section>

      <section className="caixa tabela-rolagem">
        <div className="caixa-cabecalho">Dias com movimento</div>
        {comMovimento.length === 0 ? (
          <div className="vazio">
            <h2>Nenhum movimento no período</h2>
            <p>Lance as vendas e os boletos para ver a projeção.</p>
          </div>
        ) : (
          <table className="tabela tabela-caixa">
            <thead>
              <tr>
                <th>Dia</th>
                <th className="direita">Dinheiro e Pix</th>
                <th className="direita">Débito</th>
                <th className="direita">Crédito</th>
                <th className="direita">Boletos</th>
                <th className="direita">Saldo no fim do dia</th>
              </tr>
            </thead>
            <tbody>
              {comMovimento.map((dia) => (
                <tr key={dia.dia} className={dia.saldoFinal < 0 ? "linha-negativa" : ""}>
                  <td className="numero sem-quebra">
                    <strong>{formatarDiaMes(dia.dia)}</strong>{" "}
                    <span className="suave">{nomeDoDia(dia.dia)}</span>
                    {dia.dia === dataDeHoje && (
                      <span className="etiqueta etiqueta-neutra etiqueta-parcela">hoje</span>
                    )}
                  </td>
                  <td className="direita numero">{dia.dinheiroPix ? formatarMoeda(dia.dinheiroPix) : "–"}</td>
                  <td className="direita numero">{dia.debito ? formatarMoeda(dia.debito) : "–"}</td>
                  <td className="direita numero">{dia.credito ? formatarMoeda(dia.credito) : "–"}</td>
                  <td className="direita numero">
                    {dia.saidas ? (
                      <>
                        −{formatarMoeda(dia.saidas)}
                        <span className="linha-detalhe">
                          {dia.boletos === 1 ? "1 boleto" : `${dia.boletos} boletos`}
                        </span>
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td className={`direita numero ${dia.saldoFinal < 0 ? "texto-erro" : ""}`}>
                    <strong>{formatarMoeda(dia.saldoFinal)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="suave espaco-acima nota-caixa">
        Como a conta é feita: dinheiro e Pix entram no dia da venda; débito, no
        dia útil seguinte; crédito, {PRAZO_DO_CREDITO} dias depois (ou no dia
        útil seguinte). As taxas da maquininha não são descontadas. Boletos
        contam no vencimento; os atrasados, hoje. Vendas futuras ainda não
        lançadas não entram na projeção.
      </p>
    </>
  );
}

/** Uma barra por dia com o saldo no fim do dia; a linha do zero no meio. */
function GraficoDoSaldo({ dias }: { dias: DiaDoCaixa[] }) {
  if (dias.length === 0) return null;
  const largura = 1000;
  const altura = 220;
  const maior = Math.max(0, ...dias.map((d) => d.saldoFinal));
  const menor = Math.min(0, ...dias.map((d) => d.saldoFinal));
  const faixa = maior - menor || 1;
  const y = (valor: number) => ((maior - valor) / faixa) * altura;
  const zero = y(0);
  const passo = largura / dias.length;
  const barra = Math.max(passo - 2, 1);

  return (
    <figure className="grafico-caixa">
      <svg
        viewBox={`0 0 ${largura} ${altura + 24}`}
        role="img"
        aria-label={`Saldo de ${formatarData(dias[0].dia)} a ${formatarData(dias.at(-1)!.dia)}, entre ${formatarMoeda(menor)} e ${formatarMoeda(maior)}.`}
        preserveAspectRatio="none"
      >
        {dias.map((dia, i) => {
          const topo = Math.min(y(dia.saldoFinal), zero);
          const h = Math.max(Math.abs(y(dia.saldoFinal) - zero), 1);
          return (
            <rect
              key={dia.dia}
              x={i * passo + 1}
              y={topo}
              width={barra}
              height={h}
              className={dia.saldoFinal < 0 ? "barra-negativa" : "barra-positiva"}
              style={{ "--ordem": i } as React.CSSProperties}
            >
              <title>{`${formatarData(dia.dia)}: ${formatarMoeda(dia.saldoFinal)}`}</title>
            </rect>
          );
        })}
        <line x1="0" x2={largura} y1={zero} y2={zero} className="linha-zero" />
      </svg>
      <figcaption className="grafico-caixa-eixo">
        <span>{formatarData(dias[0].dia)}</span>
        <span>
          máx. {formatarMoeda(maior)} · mín. {formatarMoeda(menor)}
        </span>
        <span>{formatarData(dias.at(-1)!.dia)}</span>
      </figcaption>
    </figure>
  );
}
