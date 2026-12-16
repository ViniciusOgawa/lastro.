import { hoje } from "@/lib/formato";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";

/** Tabelas e suas chaves, na ordem em que devem ser restauradas. */
const TABELAS = [
  ["categorias", "id"],
  ["favorecidos", "id"],
  ["compras", "id"],
  ["recorrencias", "id"],
  ["contas", "id"],
  ["vendas", "dia"],
  ["saldos", "dia"],
] as const;

/** O Supabase devolve no máximo 1000 linhas por consulta. */
const POR_VEZ = 1000;

/**
 * Cópia de todas as tabelas num arquivo JSON. Se uma parte falhar, não sai
 * arquivo nenhum: um backup incompleto passaria por bom.
 */
export async function GET() {
  await exigirUsuario();
  const supabase = await criarClienteServidor();

  const tabelas: Record<string, unknown[]> = {};
  for (const [tabela, chave] of TABELAS) {
    const linhas: unknown[] = [];
    let total = 0;
    do {
      const { data, error, count } = await supabase
        .from(tabela)
        .select("*", { count: "exact" })
        .order(chave)
        .range(linhas.length, linhas.length + POR_VEZ - 1);
      if (error || count === null || (data.length === 0 && linhas.length < count)) {
        console.error("Backup: falha na tabela", tabela, error?.message);
        return new Response("Não foi possível gerar o backup. Tente de novo.", {
          status: 500,
        });
      }
      linhas.push(...data);
      total = count;
    } while (linhas.length < total);
    tabelas[tabela] = linhas;
  }

  const backup = {
    sistema: "lastro",
    versao: 1,
    gerado_em: new Date().toISOString(),
    quantidades: Object.fromEntries(
      Object.entries(tabelas).map(([nome, linhas]) => [nome, linhas.length]),
    ),
    tabelas,
  };
  return new Response(JSON.stringify(backup, null, 1), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="lastro-backup-${hoje()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
