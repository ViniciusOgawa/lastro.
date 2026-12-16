// Foto do boleto no navegador: reduz, para guardar e para o servidor ler.

import type { RespostaDaFoto } from "./leitura";

/** Limite do envio ao servidor (a Vercel recusa acima de 4,5 MB). */
export const TAMANHO_MAXIMO_DA_LEITURA = 4 * 1024 * 1024;

/** Lado maior, em pixels, da foto que a IA lê. */
const LADO_DA_LEITURA = 2400;

/** Lado maior da foto guardada: legível, e ocupa pouco do espaço gratuito. */
export const LADO_DA_GUARDADA = 1600;

/** Versão JPEG menor da foto, ou null se o navegador não consegue abri-la. */
export async function reduzirFoto(
  arquivo: File,
  lado: number,
  qualidade: number,
): Promise<Blob | null> {
  let imagem: ImageBitmap;
  try {
    imagem = await createImageBitmap(arquivo);
  } catch {
    // Formato que este navegador não abre (HEIC fora do iPhone, por exemplo).
    return null;
  }
  const escala = Math.min(1, lado / Math.max(imagem.width, imagem.height));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(imagem.width * escala));
  tela.height = Math.max(1, Math.round(imagem.height * escala));
  const pincel = tela.getContext("2d");
  if (!pincel) return null;
  // Fundo branco: um PNG transparente viraria preto no JPEG.
  pincel.fillStyle = "#fff";
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
  imagem.close();
  return new Promise((resolver) => tela.toBlob(resolver, "image/jpeg", qualidade));
}

export async function lerFoto(arquivo: File, sinal: AbortSignal): Promise<RespostaDaFoto> {
  const foto = await reduzirFoto(arquivo, LADO_DA_LEITURA, 0.85);
  if (!foto || foto.size > TAMANHO_MAXIMO_DA_LEITURA) {
    return { erro: "Não consegui abrir esta foto para ler. Use JPG ou PNG, ou preencha à mão." };
  }
  try {
    const resposta = await fetch("/contas/ler-foto", {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: foto,
      signal: sinal,
    });
    if (resposta.redirected) {
      return { erro: "Sua sessão terminou. Entre de novo para ler a foto." };
    }
    return (await resposta.json()) as RespostaDaFoto;
  } catch {
    return { erro: "Não consegui ler a foto. Confira a internet ou preencha à mão." };
  }
}
