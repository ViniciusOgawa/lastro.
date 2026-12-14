import { createBrowserClient } from "@supabase/ssr";
import { supabaseChave, supabaseUrl } from "./config";

/**
 * Cliente do Supabase no navegador. Usado só para enviar anexos direto ao
 * espaço de arquivos, sem passar o arquivo pelo servidor do sistema.
 */
export function criarClienteNavegador() {
  return createBrowserClient(supabaseUrl, supabaseChave);
}
