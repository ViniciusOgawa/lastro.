// Foto do boleto no navegador: reduz e manda para o servidor ler.

import type { RespostaDaFoto } from "./leitura";

/** Limite do envio ao servidor (a Vercel recusa acima de 4,5 MB). */
export const TAMANHO_MAXIMO_DA_LEITURA = 4 * 1024 * 1024;

/** Lado maior, em pixels: mantém legíveis os números da linha digitável. */
const LADO_MAXIMO = 2400;

async function reduzir(arquivo: File): Promise<Blob | null> {
  let imagem: ImageBitmap;
  try {
    imagem = await createImageBitmap(arquivo);
  } catch {
    // Formato que este navegador não abre (HEIC fora do iPhone, por exemplo).
    return null;
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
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
  return new Promise((resolver) => tela.toBlob(resolver, "image/jpeg", 0.85));
}

export async function lerFoto(arquivo: File, sinal: AbortSignal): Promise<RespostaDaFoto> {
  const foto = await reduzir(arquivo);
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
