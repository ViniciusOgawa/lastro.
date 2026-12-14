import type { Metadata } from "next";
import { Marca, NOME_DO_SISTEMA } from "@/componentes/marca";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { FormularioEntrada } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaEntrada() {
  return (
    <main className="entrar">
      <div className="entrar-marca">
        <Marca />
      </div>

      <div className="entrar-cartao">
        <h1 className="entrar-titulo">
          Entrar<span className="so-leitor"> no {NOME_DO_SISTEMA}</span>
        </h1>

        {!supabaseConfigurado && (
          <p className="aviso aviso-atencao">
            O sistema ainda não foi ligado ao banco de dados. Crie o arquivo{" "}
            <code>.env.local</code> seguindo o <code>.env.example</code> e
            reinicie o servidor.
          </p>
        )}

        <FormularioEntrada desligado={!supabaseConfigurado} />
      </div>

      <p className="entrar-rodape">
        Não há cadastro: peça seu usuário a quem administra o sistema.
      </p>
    </main>
  );
}
