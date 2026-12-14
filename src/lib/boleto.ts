// Leitura do código de barras e da linha digitável dos boletos, pelas regras
// da FEBRABAN. Aceita os quatro formatos:
//
// * boleto bancário: linha digitável (47 algarismos) ou código de barras (44);
// * conta de consumo e tributos ("arrecadação", começa com 8): linha
//   digitável (48) ou código de barras (44).
//
// Os dígitos verificadores são conferidos: um número digitado errado é
// recusado em vez de preencher um valor ou uma data errada.

export type LeituraDoBoleto = {
  tipo: "bancario" | "arrecadacao";
  /** Linha digitável, só os algarismos: o que se cola no app do banco. */
  linha: string;
  valor: number | null;
  vencimento: string | null;
};

export type ResultadoDaLeitura = LeituraDoBoleto | { erro: string };

const so = (texto: string) => texto.replace(/\D/g, "");

/** Módulo 10: pesos 2 e 1 alternados da direita para a esquerda. */
function modulo10(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    const produto = Number(numero[i]) * peso;
    soma += produto > 9 ? produto - 9 : produto;
    peso = peso === 2 ? 1 : 2;
  }
  return (10 - (soma % 10)) % 10;
}

/** Soma do módulo 11 com pesos de 2 a 9, da direita para a esquerda. */
function restoModulo11(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    soma += Number(numero[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  return soma % 11;
}

/** Dígito geral do boleto bancário: resultados 0, 10 e 11 viram 1. */
function dvBancario(numero: string): number {
  const dv = 11 - restoModulo11(numero);
  return dv === 0 || dv > 9 ? 1 : dv;
}

/** Dígito da arrecadação em módulo 11: restos 0 e 1 viram 0. */
function dvArrecadacao11(numero: string): number {
  const resto = restoModulo11(numero);
  return resto === 0 || resto === 1 ? 0 : 11 - resto;
}

// ---------------------------------------------------------------------------
// Vencimento: dias contados a partir de 07/10/1997. O contador chegou a 9999
// em 21/02/2025 e recomeçou em 1000 no dia seguinte; por isso, entre as datas
// possíveis, vale a mais próxima de hoje.
// ---------------------------------------------------------------------------

const BASE = Date.UTC(1997, 9, 7);
const DIA = 24 * 60 * 60 * 1000;

function vencimentoDoFator(fator: number, hoje: string): string | null {
  if (fator === 0) return null;
  const agora = Date.parse(`${hoje}T00:00:00Z`);
  let melhor: number | null = null;
  for (let ciclo = 0; ciclo <= 2; ciclo++) {
    const data = BASE + (fator + ciclo * 9000) * DIA;
    if (melhor === null || Math.abs(data - agora) < Math.abs(melhor - agora)) {
      melhor = data;
    }
  }
  return melhor === null ? null : new Date(melhor).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Boleto bancário
// ---------------------------------------------------------------------------

/** Linha digitável (47) a partir do código de barras (44). */
function linhaBancaria(barras: string): string {
  const campo1 = barras.slice(0, 4) + barras.slice(19, 24);
  const campo2 = barras.slice(24, 34);
  const campo3 = barras.slice(34, 44);
  return (
    campo1 +
    modulo10(campo1) +
    campo2 +
    modulo10(campo2) +
    campo3 +
    modulo10(campo3) +
    barras[4] +
    barras.slice(5, 19)
  );
}

function lerBancario(barras: string, hoje: string): ResultadoDaLeitura {
  if (Number(barras[4]) !== dvBancario(barras.slice(0, 4) + barras.slice(5))) {
    return { erro: "O código não confere. Verifique se foi digitado certo." };
  }
  const centavos = Number(barras.slice(9, 19));
  return {
    tipo: "bancario",
    linha: linhaBancaria(barras),
    valor: centavos > 0 ? centavos / 100 : null,
    vencimento: vencimentoDoFator(Number(barras.slice(5, 9)), hoje),
  };
}

// ---------------------------------------------------------------------------
// Arrecadação (contas de consumo e tributos)
// ---------------------------------------------------------------------------

function dvDoBloco(bloco: string, usaModulo10: boolean): number {
  return usaModulo10 ? modulo10(bloco) : dvArrecadacao11(bloco);
}

function lerArrecadacao(barras: string): ResultadoDaLeitura {
  // O terceiro algarismo diz o módulo e se o campo de valor é em reais.
  const identificador = barras[2];
  if (!"6789".includes(identificador)) {
    return { erro: "Este código de conta de consumo não é reconhecido." };
  }
  const usaModulo10 = identificador === "6" || identificador === "7";
  const semDv = barras.slice(0, 3) + barras.slice(4);
  if (Number(barras[3]) !== dvDoBloco(semDv, usaModulo10)) {
    return { erro: "O código não confere. Verifique se foi digitado certo." };
  }
  const linha = [0, 11, 22, 33]
    .map((inicio) => {
      const bloco = barras.slice(inicio, inicio + 11);
      return bloco + dvDoBloco(bloco, usaModulo10);
    })
    .join("");
  const centavos = Number(barras.slice(4, 15));
  const emReais = identificador === "6" || identificador === "8";
  return {
    tipo: "arrecadacao",
    linha,
    valor: emReais && centavos > 0 ? centavos / 100 : null,
    // Contas de consumo não têm vencimento no código.
    vencimento: null,
  };
}

// ---------------------------------------------------------------------------

/**
 * Lê o que a pessoa digitou, colou ou passou no leitor. Pontos, espaços e
 * outros sinais são ignorados.
 */
export function lerBoleto(texto: string, hoje: string): ResultadoDaLeitura {
  const d = so(texto);

  if (d.length === 47) {
    const campos = [
      [d.slice(0, 9), d[9]],
      [d.slice(10, 20), d[20]],
      [d.slice(21, 31), d[31]],
    ];
    if (campos.some(([campo, dv]) => modulo10(campo) !== Number(dv))) {
      return { erro: "A linha digitável não confere. Verifique os números." };
    }
    const barras =
      d.slice(0, 4) +
      d[32] +
      d.slice(33, 47) +
      d.slice(4, 9) +
      d.slice(10, 20) +
      d.slice(21, 31);
    return lerBancario(barras, hoje);
  }

  if (d.length === 48 && d[0] === "8") {
    const usaModulo10 = d[2] === "6" || d[2] === "7";
    const blocos = [0, 12, 24, 36].map((i) => d.slice(i, i + 12));
    if (
      blocos.some(
        (bloco) =>
          dvDoBloco(bloco.slice(0, 11), usaModulo10) !== Number(bloco[11]),
      )
    ) {
      return { erro: "A linha digitável não confere. Verifique os números." };
    }
    return lerArrecadacao(blocos.map((bloco) => bloco.slice(0, 11)).join(""));
  }

  if (d.length === 44) {
    return d[0] === "8" ? lerArrecadacao(d) : lerBancario(d, hoje);
  }

  return {
    erro: `Um boleto tem 44, 47 ou 48 números; este tem ${d.length}.`,
  };
}

/** Linha digitável com os espaços e pontos de costume, para mostrar. */
export function formatarLinha(linha: string): string {
  if (linha.length === 47) {
    const l = linha;
    return `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;
  }
  if (linha.length === 48) {
    return [0, 12, 24, 36]
      .map((i) => `${linha.slice(i, i + 11)}-${linha[i + 11]}`)
      .join(" ");
  }
  return linha;
}
