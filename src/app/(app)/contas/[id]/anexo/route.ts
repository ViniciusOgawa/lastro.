import { NextResponse } from "next/server";
import { ESPACO_DE_ANEXOS } from "@/lib/anexos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";

/**
 * Abre o anexo de um boleto. O espaço de arquivos é privado: o sistema cria
 * um endereço que vale por um minuto e manda o navegador para ele.
 */
export async function GET(
  _requisicao: Request,
  { params }: RouteContext<"/contas/[id]/anexo">,
) {
  await exigirUsuario();
  const { id } = await params;
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("contas")
    .select("anexo")
    .eq("id", id)
    .maybeSingle();
  if (!data?.anexo) {
    return new NextResponse("Este boleto não tem anexo.", { status: 404 });
  }
  const { data: assinado, error } = await supabase.storage
    .from(ESPACO_DE_ANEXOS)
    .createSignedUrl(data.anexo, 60);
  if (error || !assinado) {
    return new NextResponse("Não foi possível abrir o anexo.", { status: 500 });
  }
  return NextResponse.redirect(assinado.signedUrl);
}
