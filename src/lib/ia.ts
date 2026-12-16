import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { interpretarIa, type LeituraDaIa } from "./leitura";

/** Para trocar de modelo, basta mudar aqui. */
const MODELO = "claude-haiku-5-5";

/** Sem a chave, o sistema funciona igual, só não lê a foto. */
export const leituraPorFotoAtiva = () => Boolean(process.env.ANTHROPIC_API_KEY);

const PEDIDO = `A imagem é a foto de um boleto brasileiro (bancário ou conta de consumo), talvez torta ou amassada. Copie os dados como estão impressos.

- eh_boleto: false se a imagem não mostra um boleto.
- linha_digitavel: os números da linha digitável, impressa normalmente no alto da ficha de compensação, só com algarismos. São 47 no boleto bancário e 48 na conta de consumo. Se a linha não aparece mas há 44 números sob o código de barras, use esses.
- beneficiario: o nome no campo Beneficiário (ou Cedente), sem CNPJ nem endereço. Não é o pagador nem o banco que emitiu a ficha, a não ser que ele seja o próprio beneficiário. Em conta de consumo, é a empresa que cobra.
- valor: o valor do documento em reais, com ponto decimal. Não é o valor com multa ou desconto.
- vencimento: no formato AAAA-MM-DD.

Use null no que não estiver legível. Não complete nem deduza algarismos: um campo vazio é melhor que um errado. Se houver mais de um boleto, leia só o que aparece mais inteiro.`;

const opcional = (tipo: string) => ({ anyOf: [{ type: tipo }, { type: "null" }] });

const ESQUEMA = {
  type: "object",
  properties: {
    eh_boleto: { type: "boolean" },
    linha_digitavel: opcional("string"),
    beneficiario: opcional("string"),
    valor: opcional("number"),
    vencimento: opcional("string"),
  },
  required: ["eh_boleto", "linha_digitavel", "beneficiario", "valor", "vencimento"],
  additionalProperties: false,
};

/** Envia a foto (JPEG) para a IA e devolve o que ela leu, ainda sem conferir. */
export async function lerFotoComIa(
  foto: Buffer,
  sinal: AbortSignal,
): Promise<LeituraDaIa | { erro: string }> {
  const falha = { erro: "Não consegui ler a foto agora. Preencha à mão ou tente de novo." };
  try {
    const cliente = new Anthropic({ timeout: 25_000, maxRetries: 1 });
    const resposta = await cliente.messages.create(
      {
        model: MODELO,
        // Inclui o raciocínio do modelo; a resposta em si é curta.
        max_tokens: 8000,
        output_config: {
          effort: "medium",
          format: { type: "json_schema", schema: ESQUEMA },
        },
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: "image/jpeg",
                  data: foto.toString("base64"),
                },
              },
              { type: "text", text: PEDIDO },
            ],
          },
        ],
      },
      { signal: sinal },
    );

    if (resposta.stop_reason !== "end_turn") {
      console.error("Leitura da foto interrompida:", resposta.stop_reason);
      return falha;
    }
    const texto = resposta.content.find((bloco) => bloco.type === "text")?.text ?? "";
    return interpretarIa(JSON.parse(texto)) ?? falha;
  } catch (erro) {
    if (erro instanceof Anthropic.APIUserAbortError) return falha;
    if (
      erro instanceof Anthropic.AuthenticationError ||
      erro instanceof Anthropic.PermissionDeniedError
    ) {
      console.error("Leitura da foto: chave recusada", erro.status);
      return { erro: "A chave da IA não foi aceita. Confira ANTHROPIC_API_KEY." };
    }
    if (erro instanceof Anthropic.RateLimitError) {
      return { erro: "Muitas leituras em pouco tempo. Espere um minuto e tente de novo." };
    }
    if (erro instanceof Anthropic.APIError) {
      // Inclui a falta de crédito na conta, que só o registro do servidor mostra.
      console.error("Leitura da foto:", erro.status, erro.message);
      return falha;
    }
    console.error("Leitura da foto: resposta inesperada");
    return falha;
  }
}
