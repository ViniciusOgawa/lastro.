import { hoje } from "@/lib/formato";
import { TAMANHO_MAXIMO_DA_LEITURA } from "@/lib/foto";
import { leituraPorFotoAtiva, lerFotoComIa } from "@/lib/ia";
import { conferirLeitura, type RespostaDaFoto } from "@/lib/leitura";
import { exigirUsuario } from "@/lib/usuario";

/** A leitura leva alguns segundos; o limite cobre uma nova tentativa. */
export const maxDuration = 60;

const responder = (corpo: RespostaDaFoto, status = 200) =>
  Response.json(corpo, { status });

/** Recebe a foto reduzida (JPEG) e devolve os dados conferidos do boleto. */
export async function POST(request: Request) {
  await exigirUsuario();

  if (!leituraPorFotoAtiva()) {
    return responder({ erro: "A leitura por foto não está ligada." }, 503);
  }
  if (request.headers.get("content-type") !== "image/jpeg") {
    return responder({ erro: "Envie uma foto." }, 415);
  }
  const foto = Buffer.from(await request.arrayBuffer());
  // Todo JPEG começa com FF D8 FF.
  if (foto.length < 3 || foto.readUIntBE(0, 3) !== 0xffd8ff) {
    return responder({ erro: "A foto não é válida." }, 400);
  }
  if (foto.length > TAMANHO_MAXIMO_DA_LEITURA) {
    return responder({ erro: "A foto é grande demais." }, 413);
  }

  const lido = await lerFotoComIa(foto, request.signal);
  return responder("erro" in lido ? lido : conferirLeitura(lido, hoje()));
}
