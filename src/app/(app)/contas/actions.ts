"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoAcao } from "@/componentes/form-com-estado";
import { CAMINHO_DE_ANEXO, ESPACO_DE_ANEXOS } from "@/lib/anexos";
import { resolverBeneficiario } from "@/lib/beneficiarios";
import { lerBoleto } from "@/lib/boleto";
import { dataValida, hoje, lerValor } from "@/lib/formato";
import { criarClienteServidor } from "@/lib/supabase/server";
import { enderecoDeRetorno } from "@/lib/retorno";
import { exigirUsuario } from "@/lib/usuario";

export type CamposConta = {
  beneficiario: string;
  valor: string;
  vencimento: string;
};

/** Boletos já lançados que podem ser o mesmo que a pessoa está salvando. */
export type PossivelRepetido = {
  boletos: { id: string; pago: boolean; lancadoEm: string }[];
  /** Nome do cadastro encontrado. */
  beneficiario: string;
  /** Volta no formulário quando a pessoa confirma que quer salvar. */
  chave: string;
  depois: "outra" | "mes";
};

export type EstadoConta = {
  erro?: string;
  repetido?: PossivelRepetido;
  // Devolvidos quando há erro, para a pessoa não precisar digitar tudo de novo.
  campos?: CamposConta;
};

function texto(formData: FormData, nome: string): string {
  return String(formData.get(nome) ?? "").trim();
}

/**
 * Lê o código de barras e o anexo do formulário. O código é conferido de novo
 * aqui, porque o que chega do navegador pode ter sido alterado.
 */
function lerExtras(
  formData: FormData,
): { codigo: string | null; anexo: string | null } | { erro: string } {
  const digitado = texto(formData, "codigo_barras");
  let codigo: string | null = null;
  if (digitado) {
    const leitura = lerBoleto(digitado, hoje());
    if ("erro" in leitura) return { erro: leitura.erro };
    codigo = leitura.linha;
  }
  const anexo = texto(formData, "anexo") || null;
  if (anexo && !CAMINHO_DE_ANEXO.test(anexo)) {
    return { erro: "O anexo não é válido. Envie o arquivo de novo." };
  }
  return { codigo, anexo };
}

export async function criarConta(
  _anterior: EstadoConta,
  formData: FormData,
): Promise<EstadoConta> {
  await exigirUsuario();

  const campos: CamposConta = {
    beneficiario: texto(formData, "beneficiario").replace(/\s+/g, " "),
    valor: texto(formData, "valor"),
    vencimento: texto(formData, "vencimento"),
  };

  if (!campos.beneficiario) {
    return { erro: "Digite o beneficiário do boleto.", campos };
  }

  const valor = lerValor(campos.valor);
  if (valor === null || valor >= 10_000_000_000) {
    return { erro: "Digite um valor válido, como 1.250,00.", campos };
  }
  if (!dataValida(campos.vencimento)) {
    return { erro: "Escolha a data de vencimento.", campos };
  }

  const extras = lerExtras(formData);
  if ("erro" in extras) return { erro: extras.erro, campos };

  const supabase = await criarClienteServidor();

  // O mesmo código de barras não entra duas vezes.
  if (extras.codigo) {
    const { data: repetido } = await supabase
      .from("contas")
      .select("vencimento, favorecido:favorecidos(nome)")
      .eq("codigo_barras", extras.codigo)
      .neq("status", "cancelada")
      .limit(1)
      .maybeSingle();
    if (repetido) {
      const quem =
        (repetido.favorecido as unknown as { nome: string } | null)?.nome ??
        "outro beneficiário";
      return {
        erro: `Este boleto já foi lançado: ${quem}, vencimento em ${repetido.vencimento.split("-").reverse().join("/")}.`,
        campos,
      };
    }
  }

  const beneficiario = await resolverBeneficiario(supabase, campos.beneficiario);
  if ("erro" in beneficiario) return { erro: beneficiario.erro, campos };

  // Mesmo beneficiário, valor e vencimento: pode ser o mesmo boleto, lançado
  // antes sem o código. Duas notas podem ter parcelas iguais, então só avisa.
  // A confirmação vale para estes dados; se mudarem, o aviso volta.
  const chave = `${beneficiario.id}|${valor}|${campos.vencimento}`;
  if (texto(formData, "confirmado") !== chave) {
    const { data: iguais, error: erroIguais } = await supabase
      .from("contas")
      .select("id, status, criado_em, codigo_barras")
      .eq("favorecido_id", beneficiario.id)
      .eq("valor", valor)
      .eq("vencimento", campos.vencimento)
      .neq("status", "cancelada")
      .order("criado_em");
    if (erroIguais) {
      return { erro: "Não foi possível salvar o boleto. Tente de novo.", campos };
    }
    // Com código nos dois, os códigos são diferentes (o igual já foi barrado
    // acima): são boletos diferentes, sem dúvida.
    const suspeitos = iguais.filter(
      (boleto) => !extras.codigo || !boleto.codigo_barras,
    );
    if (suspeitos.length > 0) {
      return {
        campos,
        repetido: {
          boletos: suspeitos.map((boleto) => ({
            id: boleto.id,
            pago: boleto.status === "paga",
            lancadoEm: boleto.criado_em,
          })),
          beneficiario: beneficiario.nome,
          chave,
          depois: formData.get("depois") === "mes" ? "mes" : "outra",
        },
      };
    }
  }

  // A descrição deixou de ser digitada; guarda o nome do beneficiário, como
  // nos boletos lançados antes da mudança.
  const { error } = await supabase.from("contas").insert({
    descricao: beneficiario.nome,
    favorecido_id: beneficiario.id,
    valor,
    vencimento: campos.vencimento,
    codigo_barras: extras.codigo,
    anexo: extras.anexo,
  });
  if (error) {
    return { erro: "Não foi possível salvar o boleto. Tente de novo.", campos };
  }

  revalidatePath("/", "layout");
  // Volta para o mês do vencimento, para o boleto aparecer na tela. Ao lançar
  // outro, o número no endereço muda a cada vez, o que faz o formulário
  // recomeçar vazio.
  redirect(
    formData.get("depois") === "outra"
      ? `/contas/nova?salva=${Date.now()}&mes=${campos.vencimento.slice(0, 7)}`
      : `/mes?mes=${campos.vencimento.slice(0, 7)}`,
  );
}

/** Marca como paga, com a data e o valor realmente pago (pode ter juros). */
export async function pagarConta(
  _anterior: EstadoAcao,
  formData: FormData,
): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  const id = texto(formData, "id");
  const pagoEm = texto(formData, "pago_em");
  const valorPago = lerValor(texto(formData, "valor_pago"));

  if (!id) return { erro: "Não foi possível registrar o pagamento." };
  if (!dataValida(pagoEm)) return { erro: "Escolha a data do pagamento." };
  if (pagoEm > hoje()) {
    return { erro: "A data do pagamento não pode ser no futuro." };
  }
  if (valorPago === null || valorPago >= 10_000_000_000) {
    return { erro: "Digite um valor válido, como 1.250,00." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("contas")
    .update({
      status: "paga",
      pago_em: pagoEm,
      valor_pago: valorPago,
      pago_por: usuario.id,
    })
    .eq("id", id)
    .eq("status", "aberta");
  if (error) return { erro: "Não foi possível registrar o pagamento." };

  revalidatePath("/", "layout");
  return {};
}

/** Volta uma conta paga para "em aberto", para corrigir um engano. */
export async function desfazerPagamento(
  _anterior: EstadoAcao,
  formData: FormData,
): Promise<EstadoAcao> {
  await exigirUsuario();
  const id = texto(formData, "id");
  if (!id) return { erro: "Não foi possível desfazer o pagamento." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("contas")
    .update({ status: "aberta", pago_em: null, valor_pago: null, pago_por: null })
    .eq("id", id)
    .eq("status", "paga");
  if (error) return { erro: "Não foi possível desfazer o pagamento." };

  revalidatePath("/", "layout");
  return {};
}

/** Conta cancelada sai das listas e dos totais, mas continua no histórico. */
export async function cancelarConta(
  _anterior: EstadoAcao,
  formData: FormData,
): Promise<EstadoAcao> {
  await exigirUsuario();
  const id = texto(formData, "id");
  if (!id) return { erro: "Não foi possível cancelar." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("contas")
    .update({ status: "cancelada" })
    .eq("id", id)
    .eq("status", "aberta");
  if (error) return { erro: "Não foi possível cancelar." };

  revalidatePath("/", "layout");
  return {};
}

export type CamposEdicao = {
  beneficiario: string;
  valor: string;
  vencimento: string;
  pago_em: string;
  valor_pago: string;
  codigo_barras: string;
  anexo: string;
};

export type EstadoEdicao = {
  erro?: string;
  campos?: CamposEdicao;
};

/**
 * Corrige um boleto já lançado. Numa compra parcelada, muda só esta parcela.
 * Num boleto pago, também permite corrigir a data e o valor do pagamento.
 */
export async function editarConta(
  _anterior: EstadoEdicao,
  formData: FormData,
): Promise<EstadoEdicao> {
  await exigirUsuario();
  const id = texto(formData, "id");
  const paga = formData.get("paga") === "true";
  const campos: CamposEdicao = {
    beneficiario: texto(formData, "beneficiario").replace(/\s+/g, " "),
    valor: texto(formData, "valor"),
    vencimento: texto(formData, "vencimento"),
    pago_em: texto(formData, "pago_em"),
    valor_pago: texto(formData, "valor_pago"),
    codigo_barras: texto(formData, "codigo_barras"),
    anexo: texto(formData, "anexo"),
  };

  if (!id) return { erro: "Não foi possível salvar. Tente de novo.", campos };
  if (!campos.beneficiario) {
    return { erro: "Digite o beneficiário do boleto.", campos };
  }
  const valor = lerValor(campos.valor);
  if (valor === null || valor >= 10_000_000_000) {
    return { erro: "Digite um valor válido, como 1.250,00.", campos };
  }
  if (!dataValida(campos.vencimento)) {
    return { erro: "Escolha a data de vencimento.", campos };
  }

  let pagamento = {};
  if (paga) {
    const valorPago = lerValor(campos.valor_pago);
    if (!dataValida(campos.pago_em)) {
      return { erro: "Escolha a data do pagamento.", campos };
    }
    if (campos.pago_em > hoje()) {
      return { erro: "A data do pagamento não pode ser no futuro.", campos };
    }
    if (valorPago === null || valorPago >= 10_000_000_000) {
      return { erro: "Digite um valor pago válido, como 1.250,00.", campos };
    }
    pagamento = { pago_em: campos.pago_em, valor_pago: valorPago };
  }

  const extras = lerExtras(formData);
  if ("erro" in extras) return { erro: extras.erro, campos };

  const supabase = await criarClienteServidor();
  const beneficiario = await resolverBeneficiario(supabase, campos.beneficiario);
  if ("erro" in beneficiario) return { erro: beneficiario.erro, campos };

  const { data: antes } = await supabase
    .from("contas")
    .select("anexo")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("contas")
    .update({
      descricao: beneficiario.nome,
      favorecido_id: beneficiario.id,
      valor,
      vencimento: campos.vencimento,
      codigo_barras: extras.codigo,
      anexo: extras.anexo,
      ...pagamento,
    })
    .eq("id", id)
    .eq("status", paga ? "paga" : "aberta")
    .select("id");
  if (error) {
    return { erro: "Não foi possível salvar. Tente de novo.", campos };
  }
  if (!data?.length) {
    // Alguém pagou, desfez ou cancelou o boleto enquanto a tela estava aberta.
    return {
      erro: "Este boleto mudou de situação. Volte e abra a edição de novo.",
      campos,
    };
  }

  // O arquivo trocado ou removido sai do espaço de arquivos.
  if (antes?.anexo && antes.anexo !== extras.anexo) {
    await supabase.storage.from(ESPACO_DE_ANEXOS).remove([antes.anexo]);
  }

  revalidatePath("/", "layout");
  redirect(
    enderecoDeRetorno(texto(formData, "volta")) ??
      `/mes?mes=${campos.vencimento.slice(0, 7)}`,
  );
}
