// Confere o que a IA leu na foto do boleto, antes de preencher o formulário.
// A IA pode trocar um algarismo sem avisar; a linha digitável tem dígitos
// verificadores e traz o valor e o vencimento dentro dela. Por isso, quando a
// linha confere, é ela que vale.

import { lerBoleto } from "./boleto";
import { dataValida, formatarData, formatarMoeda } from "./formato";

/** O que a IA devolve, do jeito que está impresso no boleto. */
export type LeituraDaIa = {
  eh_boleto: boolean;
  linha_digitavel: string | null;
  beneficiario: string | null;
  valor: number | null;
  vencimento: string | null;
};

/** O que vai para o formulário. */
export type LeituraDaFoto = {
  /** Só vem preenchida quando os dígitos verificadores conferem. */
  linha: string | null;
  beneficiario: string | null;
  valor: number | null;
  vencimento: string | null;
  avisos: string[];
};

export type RespostaDaFoto = LeituraDaFoto | { erro: string };

/** Confere a forma da resposta: o texto veio de fora do sistema. */
export function interpretarIa(dados: unknown): LeituraDaIa | null {
  if (typeof dados !== "object" || dados === null) return null;
  const d = dados as Record<string, unknown>;
  if (typeof d.eh_boleto !== "boolean") return null;
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const data = texto(d.vencimento);
  return {
    eh_boleto: d.eh_boleto,
    linha_digitavel: texto(d.linha_digitavel),
    beneficiario:
      texto(d.beneficiario)?.replace(/\s+/g, " ").slice(0, 120) ?? null,
    valor:
      typeof d.valor === "number" && d.valor > 0 && d.valor < 1e10
        ? Math.round(d.valor * 100) / 100
        : null,
    vencimento: data && dataValida(data) ? data : null,
  };
}

export function conferirLeitura(ia: LeituraDaIa, hoje: string): RespostaDaFoto {
  if (!ia.eh_boleto) {
    return { erro: "Não encontrei um boleto nesta foto. Tire outra ou preencha à mão." };
  }

  const resultado = ia.linha_digitavel ? lerBoleto(ia.linha_digitavel, hoje) : null;
  const codigo = resultado && !("erro" in resultado) ? resultado : null;
  const valor = codigo?.valor ?? ia.valor;
  const vencimento = codigo?.vencimento ?? ia.vencimento;

  if (!codigo && !ia.beneficiario && valor === null && !vencimento) {
    return { erro: "Não consegui ler esta foto. Tire outra, mais de perto e com boa luz." };
  }

  const avisos: string[] = [];
  if (!codigo) {
    avisos.push(
      "Não consegui confirmar a linha digitável, e ela ficou em branco. Confira o valor e o vencimento com o papel.",
    );
  } else {
    if (codigo.valor !== null && ia.valor !== null && codigo.valor !== ia.valor) {
      avisos.push(
        `O valor lido no papel (${formatarMoeda(ia.valor)}) é diferente do valor do código (${formatarMoeda(codigo.valor)}). Usei o do código.`,
      );
    }
    if (codigo.vencimento && ia.vencimento && codigo.vencimento !== ia.vencimento) {
      avisos.push(
        `O vencimento lido no papel (${formatarData(ia.vencimento)}) é diferente do vencimento do código (${formatarData(codigo.vencimento)}). Usei o do código.`,
      );
    }
    const soDoPapel = [
      codigo.valor === null && valor !== null ? "o valor" : "",
      codigo.vencimento === null && vencimento ? "o vencimento" : "",
    ].filter(Boolean);
    if (soDoPapel.length) {
      avisos.push(`O código não traz ${soDoPapel.join(" nem ")}: confira com o papel.`);
    }
  }

  const faltando = [
    ia.beneficiario ? "" : "o beneficiário",
    valor === null ? "o valor" : "",
    vencimento ? "" : "o vencimento",
  ].filter(Boolean);
  if (faltando.length) avisos.push(`Não consegui ler ${faltando.join(" nem ")}.`);

  return {
    linha: codigo?.linha ?? null,
    beneficiario: ia.beneficiario,
    valor,
    vencimento,
    avisos,
  };
}

/** Palavras do nome, sem acentos, sinais e a forma jurídica (LTDA, S/A…). */
function palavrasDoNome(nome: string): string[] {
  const palavras = nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\bs\s*[/.]\s*a\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ");
  const juridicas = new Set(["ltda", "sa", "me", "epp", "eireli"]);
  while (palavras.length > 1 && juridicas.has(palavras[palavras.length - 1])) {
    palavras.pop();
  }
  return palavras;
}

/**
 * Procura, entre os cadastrados, o nome lido na foto. Aceita a falta da forma
 * jurídica e nomes cortados ("ELIAN INDUSTRIA" e "ELIAN INDUSTRIA TEXTIL"),
 * desde que tenham ao menos duas palavras e só um cadastrado sirva.
 */
export function acharBeneficiario(lido: string, cadastrados: string[]): string | null {
  const procurado = palavrasDoNome(lido).join(" ");
  if (!procurado) return null;
  const nomes = cadastrados.map((nome) => ({
    nome,
    chave: palavrasDoNome(nome).join(" "),
  }));

  const iguais = nomes.filter((n) => n.chave === procurado);
  if (iguais.length > 0) {
    const igual = iguais.find((n) => n.nome.toLowerCase() === lido.toLowerCase());
    return igual?.nome ?? (iguais.length === 1 ? iguais[0].nome : null);
  }

  const parecidos = nomes.filter(({ chave }) => {
    const [menor, maior] =
      chave.length < procurado.length ? [chave, procurado] : [procurado, chave];
    return menor.includes(" ") && maior.startsWith(`${menor} `);
  });
  return parecidos.length === 1 ? parecidos[0].nome : null;
}
