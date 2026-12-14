"use server";

import { revalidatePath } from "next/cache";
import type { EstadoAcao } from "@/componentes/form-com-estado";
import { hoje } from "@/lib/formato";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";

/** Grava o saldo de hoje (início do dia), no lugar do que havia. */
export async function salvarSaldo(
  _anterior: EstadoAcao,
  formData: FormData,
): Promise<EstadoAcao> {
  await exigirUsuario();
  const texto = String(formData.get("saldo") ?? "").trim();
  const negativo = texto.startsWith("-");
  const centavos = texto.replace(/\D/g, "");
  if (!centavos) return { erro: "Digite o saldo, mesmo que seja 0,00." };
  const valor = (negativo ? -1 : 1) * (Number(centavos) / 100);
  if (Math.abs(valor) >= 1_000_000_000_000) return { erro: "O valor é alto demais." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("saldos")
    .upsert({ dia: hoje(), valor }, { onConflict: "dia" });
  if (error) return { erro: "Não foi possível salvar o saldo. Tente de novo." };

  revalidatePath("/caixa");
  return {};
}
