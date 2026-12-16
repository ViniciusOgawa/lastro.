// Envio do anexo na hora de salvar o boleto. O arquivo vai direto do navegador
// para o espaço de arquivos do Supabase; o servidor recebe só o caminho dele.

import { ESPACO_DE_ANEXOS, TAMANHO_MAXIMO_DO_ANEXO, TIPOS_DE_ANEXO } from "./anexos";
import { LADO_DA_GUARDADA, reduzirFoto } from "./foto";
import { criarClienteNavegador } from "./supabase/navegador";

export const extensaoDe = (arquivo: File) =>
  arquivo.name.split(".").pop()?.toLowerCase() ?? "";

/** Foto reduzida para guardar; PDF e foto que não abre ficam como estão. */
async function preparar(arquivo: File): Promise<{ corpo: Blob; extensao: string }> {
  const extensao = extensaoDe(arquivo);
  if (extensao !== "pdf") {
    const reduzida = await reduzirFoto(arquivo, LADO_DA_GUARDADA, 0.8);
    if (reduzida && reduzida.size < arquivo.size) {
      return { corpo: reduzida, extensao: "jpg" };
    }
  }
  return { corpo: arquivo, extensao };
}

async function enviar(arquivo: File): Promise<{ caminho: string } | { erro: string }> {
  const { corpo, extensao } = await preparar(arquivo);
  if (corpo.size > TAMANHO_MAXIMO_DO_ANEXO) {
    return { erro: "O anexo passa de 10 MB. Escolha outro ou remova-o para salvar." };
  }
  const mes = new Date().toISOString().slice(0, 7);
  const caminho = `${mes}/${crypto.randomUUID()}.${extensao}`;
  const { error } = await criarClienteNavegador()
    .storage.from(ESPACO_DE_ANEXOS)
    .upload(caminho, corpo, { contentType: TIPOS_DE_ANEXO[extensao], upsert: false });
  if (error) {
    return {
      erro: "Não foi possível enviar o anexo, e o boleto não foi salvo. Tente de novo, ou remova o anexo para salvar sem ele.",
    };
  }
  return { caminho };
}

/**
 * Envia o arquivo escolhido e chama a ação que salva o boleto. Se ela recusar,
 * o arquivo enviado é apagado, para não ocupar espaço sem um boleto.
 */
export async function salvarComAnexo<
  Estado extends { erro?: string; repetido?: unknown; campos?: object },
>(
  acao: (anterior: Estado, formData: FormData) => Promise<Estado>,
  arquivo: File | null,
  anterior: Estado,
  formData: FormData,
): Promise<Estado> {
  if (!arquivo) return acao(anterior, formData);

  const anexoAtual = String(formData.get("anexo") ?? "");
  const envio = await enviar(arquivo);
  if ("erro" in envio) {
    // Devolve o que foi digitado, como as ações fazem quando há erro.
    const campos = Object.fromEntries(
      [...formData].filter(([, valor]) => typeof valor === "string"),
    );
    return { erro: envio.erro, campos } as Estado;
  }

  formData.set("anexo", envio.caminho);
  // Ao salvar, a ação redireciona e nada abaixo roda.
  const estado = await acao(anterior, formData);
  if (estado?.erro || estado?.repetido) {
    await criarClienteNavegador()
      .storage.from(ESPACO_DE_ANEXOS)
      .remove([envio.caminho]);
    if (estado.campos && "anexo" in estado.campos) {
      return { ...estado, campos: { ...estado.campos, anexo: anexoAtual } };
    }
  }
  return estado;
}
