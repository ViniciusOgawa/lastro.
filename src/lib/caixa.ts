// Fluxo de caixa: parte do saldo informado e soma, dia a dia, o que entra
// das vendas e o que sai com os boletos. Datas como texto "AAAA-MM-DD".

import { somarDias } from "./meses";
import type { Venda } from "./vendas";

/** Prazos de recebimento usados na projeção. */
export const PRAZO_DO_DEBITO = 1; // dia útil seguinte
export const PRAZO_DO_CREDITO = 30; // dias corridos, à vista

const diaDaSemana = (data: string) =>
  new Date(`${data}T00:00:00Z`).getUTCDay();

/** O próprio dia, se for útil; senão, a segunda-feira seguinte. */
export function proximoDiaUtil(data: string): string {
  const semana = diaDaSemana(data);
  if (semana === 6) return somarDias(data, 2);
  if (semana === 0) return somarDias(data, 1);
  return data;
}

/** Dia em que o dinheiro de cada forma de pagamento cai na conta. */
function liquidacoes(venda: Venda): { dia: string; tipo: Entrada; valor: number }[] {
  return [
    { dia: venda.dia, tipo: "dinheiroPix", valor: Number(venda.dinheiro) + Number(venda.pix) },
    { dia: proximoDiaUtil(somarDias(venda.dia, PRAZO_DO_DEBITO)), tipo: "debito", valor: Number(venda.debito) },
    { dia: proximoDiaUtil(somarDias(venda.dia, PRAZO_DO_CREDITO)), tipo: "credito", valor: Number(venda.credito) },
  ];
}

type Entrada = "dinheiroPix" | "debito" | "credito";

export type BoletoDoCaixa = {
  status: "aberta" | "paga";
  valor: number;
  valor_pago: number | null;
  vencimento: string;
  pago_em: string | null;
};

export type DiaDoCaixa = {
  dia: string;
  /** Dia que já passou (ou hoje): os números são o que aconteceu. */
  realizado: boolean;
  saldoInicial: number;
} & Record<Entrada, number> & {
    entradas: number;
    saidas: number;
    boletos: number;
    saldoFinal: number;
  };

export type FluxoDeCaixa = {
  /** Saldo informado de onde a conta parte; null se nunca foi informado. */
  saldoInformado: { dia: string; valor: number } | null;
  dias: DiaDoCaixa[];
};

/**
 * Calcula o caixa de cada dia, do saldo informado até `fim`, e devolve os
 * dias a partir de `inicio`.
 *
 * - O saldo informado vale para o início do dia em que foi registrado.
 * - Boletos pagos contam no dia do pagamento, pelo valor pago.
 * - Boletos em aberto contam no vencimento; os atrasados, hoje.
 * - Vendas entram pelo prazo de cada forma de pagamento.
 */
export function calcularFluxo({
  saldo,
  vendas,
  boletos,
  hoje,
  inicio,
  fim,
}: {
  saldo: { dia: string; valor: number } | null;
  vendas: Venda[];
  boletos: BoletoDoCaixa[];
  hoje: string;
  inicio: string;
  fim: string;
}): FluxoDeCaixa {
  const partida = saldo && saldo.dia <= inicio ? saldo.dia : inicio;

  const entradas = new Map<string, Record<Entrada, number>>();
  for (const venda of vendas) {
    if (venda.fechado) continue;
    for (const { dia, tipo, valor } of liquidacoes(venda)) {
      if (!valor || dia < partida || dia > fim) continue;
      const doDia = entradas.get(dia) ?? { dinheiroPix: 0, debito: 0, credito: 0 };
      doDia[tipo] += valor;
      entradas.set(dia, doDia);
    }
  }

  const saidas = new Map<string, { valor: number; quantos: number }>();
  for (const boleto of boletos) {
    const dia =
      boleto.status === "paga"
        ? boleto.pago_em
        : boleto.vencimento < hoje
          ? hoje
          : boleto.vencimento;
    if (!dia || dia < partida || dia > fim) continue;
    const valor = Number(boleto.status === "paga" ? (boleto.valor_pago ?? boleto.valor) : boleto.valor);
    const doDia = saidas.get(dia) ?? { valor: 0, quantos: 0 };
    doDia.valor += valor;
    doDia.quantos += 1;
    saidas.set(dia, doDia);
  }

  const dias: DiaDoCaixa[] = [];
  let saldoCorrente = saldo && saldo.dia <= inicio ? Number(saldo.valor) : 0;
  for (let dia = partida; dia <= fim; dia = somarDias(dia, 1)) {
    const e = entradas.get(dia) ?? { dinheiroPix: 0, debito: 0, credito: 0 };
    const s = saidas.get(dia) ?? { valor: 0, quantos: 0 };
    const totalEntradas = e.dinheiroPix + e.debito + e.credito;
    const saldoInicial = saldoCorrente;
    saldoCorrente = Math.round((saldoCorrente + totalEntradas - s.valor) * 100) / 100;
    if (dia >= inicio) {
      dias.push({
        dia,
        realizado: dia <= hoje,
        saldoInicial,
        ...e,
        entradas: totalEntradas,
        saidas: s.valor,
        boletos: s.quantos,
        saldoFinal: saldoCorrente,
      });
    }
  }

  return { saldoInformado: saldo, dias };
}
