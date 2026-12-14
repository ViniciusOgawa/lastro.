/**
 * Endereço para onde a pessoa volta depois de editar um boleto. Só aceita os
 * caminhos internos conhecidos, para o parâmetro não virar um redirecionamento
 * para outro site.
 */
export function enderecoDeRetorno(volta: string | null | undefined): string | null {
  if (!volta) return null;
  if (volta === "ultimos") return "/contas";
  if (/^\/busca(\?[^\s#]*)?$/.test(volta) && !volta.includes("//")) return volta;
  return null;
}
