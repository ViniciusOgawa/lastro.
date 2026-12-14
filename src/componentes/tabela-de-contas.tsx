import { Paperclip } from "lucide-react";
import { AcoesConta } from "@/componentes/acoes-conta";
import { CopiarCodigo } from "@/componentes/copiar-codigo";
import {
  formatarData,
  formatarDiaMes,
  formatarMoeda,
  horaDoMomento,
} from "@/lib/formato";

// Lista de boletos usada na tela inicial e na tela do mês.

export type Conta = {
  id: string;
  descricao: string;
  valor: number;
  vencimento: string;
  status: "aberta" | "paga" | "cancelada";
  parcela_numero: number | null;
  compra: { num_parcelas: number } | null;
  pago_em: string | null;
  valor_pago: number | null;
  favorecido: { nome: string } | null;
  criado_em: string;
  codigo_barras: string | null;
  anexo: string | null;
};

/** Colunas a pedir ao banco para montar uma `Conta`. */
export const COLUNAS_DA_CONTA =
  "id, descricao, valor, vencimento, status, pago_em, valor_pago, parcela_numero, criado_em, codigo_barras, anexo, favorecido:favorecidos(nome), compra:compras(num_parcelas)";

export const somarContas = (contas: Conta[]) =>
  contas.reduce((total, conta) => total + Number(conta.valor), 0);

export function pluralDeContas(quantidade: number): string {
  return quantidade === 1 ? "1 boleto" : `${quantidade} boletos`;
}

/** Nome mostrado na lista: o beneficiário, ou a descrição nos boletos sem ele. */
export function nomeDaConta(conta: Conta): string {
  return conta.favorecido?.nome ?? conta.descricao;
}

export function TabelaDeContas({
  contas,
  dataDeHoje,
  comAno = false,
  comHora = false,
  somenteAbertas = false,
}: {
  contas: Conta[];
  dataDeHoje: string;
  comAno?: boolean;
  /** Mostra a hora em que cada boleto foi lançado. */
  comHora?: boolean;
  /** A lista só tem boletos em aberto (o pago sai dela). */
  somenteAbertas?: boolean;
}) {
  return (
    <div className="tabela-rolagem">
      <table className="tabela tabela-cartoes">
        <thead>
          <tr>
            <th>Vence</th>
            <th>Beneficiário</th>
            <th className="direita">Valor</th>
            <th>Situação</th>
            <th className="direita">Ações</th>
          </tr>
        </thead>
        <tbody>
          {contas.map((conta) => {
            const valor = Number(conta.valor);
            const valorPago = Number(conta.valor_pago ?? valor);
            const nome = nomeDaConta(conta);

            return (
              <tr key={conta.id}>
                <td className="numero c-vence" data-rotulo="Vence">
                  {comAno
                    ? formatarData(conta.vencimento)
                    : formatarDiaMes(conta.vencimento)}
                </td>
                <td className="larga c-conta">
                  {nome}
                  {(conta.codigo_barras || conta.anexo) && (
                    <span className="conta-extras">
                      {conta.codigo_barras && conta.status === "aberta" && (
                        <CopiarCodigo linha={conta.codigo_barras} />
                      )}
                      {conta.anexo && (
                        <a
                          href={`/contas/${conta.id}/anexo`}
                          target="_blank"
                          rel="noreferrer"
                          className="botao-icone"
                          aria-label="Ver foto ou PDF do boleto"
                          title="Ver foto ou PDF do boleto"
                        >
                          <Paperclip className="icone" aria-hidden />
                        </a>
                      )}
                    </span>
                  )}
                  {conta.parcela_numero && conta.compra && (
                    <span className="etiqueta etiqueta-neutra etiqueta-parcela">
                      parcela {conta.parcela_numero}/{conta.compra.num_parcelas}
                    </span>
                  )}
                  {comHora && (
                    <span className="linha-detalhe numero">
                      lançado às {horaDoMomento(conta.criado_em)}
                    </span>
                  )}
                </td>
                <td className="direita numero c-valor">
                  {formatarMoeda(valor)}
                  {conta.status === "paga" && valorPago !== valor && (
                    <span className="linha-detalhe">
                      pago {formatarMoeda(valorPago)}
                    </span>
                  )}
                </td>
                <td className="c-situacao">
                  <Situacao conta={conta} dataDeHoje={dataDeHoje} />
                </td>
                <td className="c-acoes">
                  {conta.status !== "cancelada" && (
                  <AcoesConta
                    hoje={dataDeHoje}
                    pagarTiraDaLista={somenteAbertas}
                    conta={{
                      id: conta.id,
                      descricao: nome,
                      valor,
                      vencimento: conta.vencimento,
                      paga: conta.status === "paga",
                    }}
                  />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Situacao({ conta, dataDeHoje }: { conta: Conta; dataDeHoje: string }) {
  if (conta.status === "cancelada") {
    return <span className="etiqueta etiqueta-neutra">Cancelado</span>;
  }
  if (conta.status === "paga") {
    return (
      <span className="etiqueta etiqueta-verde">
        Paga{conta.pago_em ? ` em ${formatarDiaMes(conta.pago_em)}` : ""}
      </span>
    );
  }
  if (conta.vencimento < dataDeHoje) {
    return <span className="etiqueta etiqueta-vermelha">Atrasada</span>;
  }
  if (conta.vencimento === dataDeHoje) {
    return <span className="etiqueta etiqueta-amarela">Vence hoje</span>;
  }
  return <span className="etiqueta etiqueta-neutra">Em aberto</span>;
}
