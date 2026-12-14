"use client";

import { Barcode } from "lucide-react";
import { useState } from "react";
import { lerBoleto, type LeituraDoBoleto } from "@/lib/boleto";
import { formatarData, formatarMoeda } from "@/lib/formato";

type Props = {
  hoje: string;
  defaultValue?: string;
  autoFocus?: boolean;
  /** Chamado quando um código válido é lido, para preencher o resto. */
  aoLer?: (leitura: LeituraDoBoleto) => void;
};

/** Quantos algarismos tem cada formato aceito. */
const TAMANHOS = [44, 47, 48];

/**
 * Campo do código de barras ou da linha digitável. Aceita digitar, colar ou
 * passar um leitor de código de barras (que digita os números e um Enter).
 */
export function CampoCodigo({ hoje, defaultValue = "", autoFocus, aoLer }: Props) {
  const [texto, setTexto] = useState(defaultValue);
  const algarismos = texto.replace(/\D/g, "");
  const leitura = TAMANHOS.includes(algarismos.length)
    ? lerBoleto(algarismos, hoje)
    : null;
  const valida = leitura && !("erro" in leitura) ? leitura : null;

  function mudar(novo: string) {
    setTexto(novo);
    const d = novo.replace(/\D/g, "");
    if (!TAMANHOS.includes(d.length)) return;
    const resultado = lerBoleto(d, hoje);
    if (!("erro" in resultado)) aoLer?.(resultado);
  }

  return (
    <div className="campo inteira">
      <label htmlFor="codigo">
        Código de barras ou linha digitável{" "}
        <span className="suave">(opcional)</span>
      </label>
      <div className="campo-com-icone">
        <Barcode className="icone" aria-hidden />
        <input
          id="codigo"
          className="entrada numero"
          inputMode="numeric"
          placeholder="Digite, cole ou passe o leitor"
          value={texto}
          onChange={(evento) => mudar(evento.target.value)}
          onKeyDown={(evento) => {
            // O leitor termina com Enter: aqui ele não deve salvar o boleto.
            if (evento.key !== "Enter") return;
            evento.preventDefault();
            if (valida) {
              document.getElementById("beneficiario")?.focus();
            }
          }}
          autoComplete="off"
          autoFocus={autoFocus}
        />
      </div>
      {/* Vai para o servidor só a linha digitável conferida, ou o texto
          como está, para o servidor recusar com a mensagem certa. */}
      <input
        type="hidden"
        name="codigo_barras"
        value={valida ? valida.linha : algarismos}
      />
      <span className="dica" aria-live="polite">
        {!algarismos
          ? "Preenche sozinho o valor e o vencimento."
          : leitura && "erro" in leitura
            ? <span className="texto-erro">{leitura.erro}</span>
            : valida
              ? [
                  valida.tipo === "bancario" ? "Boleto bancário" : "Conta de consumo",
                  valida.valor === null ? "sem valor no código" : formatarMoeda(valida.valor),
                  valida.vencimento === null
                    ? "sem vencimento no código"
                    : `vence em ${formatarData(valida.vencimento)}`,
                ].join(" · ")
              : `${algarismos.length} números até agora.`}
      </span>
    </div>
  );
}
