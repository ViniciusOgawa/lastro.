// Planilhas em CSV no formato que o Excel em português abre direto: ponto e
// vírgula entre as colunas, vírgula nos decimais e a marca BOM no começo,
// para os acentos aparecerem certos.

type Celula = string | number | null | undefined;

const numero = (valor: number) => valor.toFixed(2).replace(".", ",");

function celula(valor: Celula): string {
  if (valor === null || valor === undefined) return "";
  const texto = typeof valor === "number" ? numero(valor) : String(valor);
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Monta o arquivo a partir de linhas de células. */
export function montarCsv(linhas: Celula[][]): string {
  return "\uFEFF" + linhas.map((linha) => linha.map(celula).join(";")).join("\r\n");
}

/** Resposta que o navegador baixa como arquivo. */
export function baixarCsv(nome: string, conteudo: string): Response {
  return new Response(conteudo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** "2026-12-14" vira "14/12/2026"; vazio continua vazio. */
export const dataBr = (data: string | null | undefined) =>
  data ? data.split("-").reverse().join("/") : "";
