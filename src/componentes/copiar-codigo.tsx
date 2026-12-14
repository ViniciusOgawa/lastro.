"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Botão que copia a linha digitável, para colar no app do banco. */
export function CopiarCodigo({ linha }: { linha: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(linha);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sem permissão para a área de transferência: mostra para copiar à mão.
      window.prompt("Copie a linha digitável:", linha);
    }
  }

  return (
    <button
      type="button"
      className="botao-icone"
      onClick={copiar}
      aria-label={copiado ? "Código copiado" : "Copiar linha digitável"}
      title={copiado ? "Copiado" : "Copiar linha digitável"}
    >
      {copiado ? (
        <Check className="icone" aria-hidden />
      ) : (
        <Copy className="icone" aria-hidden />
      )}
    </button>
  );
}
