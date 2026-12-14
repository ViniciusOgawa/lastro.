"use client";

import { Printer } from "lucide-react";

/**
 * Abre a janela de impressão do navegador, que também salva em PDF. A página
 * tem uma versão própria para impressão, sem o menu e sem os botões.
 */
export function BotaoImprimir() {
  return (
    <button type="button" className="botao" onClick={() => window.print()}>
      <Printer className="icone" aria-hidden />
      PDF
    </button>
  );
}
