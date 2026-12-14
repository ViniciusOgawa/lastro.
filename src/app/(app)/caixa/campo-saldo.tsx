"use client";

import { useActionState, useState } from "react";
import { formatarValorDeCampo, mascararValor } from "@/lib/formato";
import { salvarSaldo } from "./actions";

/** Máscara de valor que aceita um sinal de menos no começo. */
function mascararComSinal(texto: string): string {
  const negativo = texto.trim().startsWith("-");
  const resto = mascararValor(texto);
  return negativo ? `-${resto}` : resto;
}

export function CampoSaldo({ atual }: { atual: number | null }) {
  const [estado, acao, enviando] = useActionState(salvarSaldo, {});
  const [texto, setTexto] = useState(
    atual === null ? "" : (atual < 0 ? "-" : "") + formatarValorDeCampo(Math.abs(atual)),
  );

  return (
    <form action={acao} className="saldo-form" aria-busy={enviando}>
      <label htmlFor="saldo">Saldo hoje em caixa e banco (R$)</label>
      <div className="form-linha">
        <input
          id="saldo"
          name="saldo"
          className="entrada numero"
          inputMode="numeric"
          placeholder="0,00"
          value={texto}
          onChange={(evento) => setTexto(mascararComSinal(evento.target.value))}
          autoComplete="off"
        />
        <button type="submit" className="botao botao-principal" disabled={enviando}>
          {enviando ? "Salvando…" : "Salvar saldo"}
        </button>
      </div>
      {estado.erro ? (
        <span className="form-erro" role="alert">{estado.erro}</span>
      ) : (
        <span className="dica">
          Some o dinheiro do caixa e o saldo das contas. Para saldo negativo,
          comece com o sinal de menos.
        </span>
      )}
    </form>
  );
}
