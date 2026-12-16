"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CampoAnexo } from "@/componentes/campo-anexo";
import { CampoBeneficiario } from "@/componentes/campo-beneficiario";
import { CampoCodigo } from "@/componentes/campo-codigo";
import type { LeituraDoBoleto } from "@/lib/boleto";
import { salvarComAnexo } from "@/lib/enviar-anexo";
import { formatarValorDeCampo, mascararValor } from "@/lib/formato";
import { editarConta, type CamposEdicao, type EstadoEdicao } from "../actions";

type Props = {
  id: string;
  paga: boolean;
  parcela: string | null;
  inicial: CamposEdicao;
  beneficiarios: string[];
  hoje: string;
  voltarPara: string;
  /** "ultimos" para voltar à lista de últimos lançados depois de salvar. */
  volta: string;
};

const estadoInicial: EstadoEdicao = {};

/** Código lido na edição: os campos de valor e vencimento são preenchidos. */
function aoLerCodigo(leitura: LeituraDoBoleto) {
  const valor = document.getElementById("valor") as HTMLInputElement | null;
  const vencimento = document.getElementById(
    "vencimento",
  ) as HTMLInputElement | null;
  if (valor && leitura.valor !== null) {
    valor.value = formatarValorDeCampo(leitura.valor);
  }
  if (vencimento && leitura.vencimento) vencimento.value = leitura.vencimento;
}

/** Aplica a máscara de valor enquanto a pessoa digita. */
const mascarar = (evento: React.ChangeEvent<HTMLInputElement>) => {
  evento.target.value = mascararValor(evento.target.value);
};

export function FormularioEdicao({
  id,
  paga,
  parcela,
  inicial,
  beneficiarios,
  hoje,
  voltarPara,
  volta,
}: Props) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [estado, acao, enviando] = useActionState(
    (anterior: EstadoEdicao, formData: FormData) =>
      salvarComAnexo(editarConta, arquivo, anterior, formData),
    estadoInicial,
  );
  // Depois de um erro, mostra o que a pessoa tinha digitado.
  const campos = estado.campos ?? inicial;

  return (
    <form
      key={estado.campos ? JSON.stringify(estado.campos) : "inicial"}
      action={acao}
      className="caixa caixa-corpo"
      aria-busy={enviando}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="paga" value={String(paga)} />
      <input type="hidden" name="volta" value={volta} />

      {estado.erro && (
        <p className="aviso aviso-erro espaco-abaixo" role="alert">
          {estado.erro}
        </p>
      )}

      {parcela && (
        <p className="aviso espaco-abaixo">
          Este boleto é a {parcela} de uma compra parcelada. A alteração vale só
          para esta parcela.
        </p>
      )}

      <div className="form-grade">
        <CampoCodigo
          hoje={hoje}
          defaultValue={campos.codigo_barras}
          aoLer={aoLerCodigo}
        />

        <div className="campo inteira">
          <label htmlFor="beneficiario">Beneficiário</label>
          <CampoBeneficiario
            id="beneficiario"
            name="beneficiario"
            opcoes={beneficiarios}
            defaultValue={campos.beneficiario}
          />
        </div>

        <div className="campo">
          <label htmlFor="valor">Valor (R$)</label>
          <input
            id="valor"
            name="valor"
            className="entrada numero"
            inputMode="numeric"
            defaultValue={campos.valor}
            onChange={mascarar}
            autoComplete="off"
            required
          />
        </div>

        <div className="campo">
          <label htmlFor="vencimento">Vencimento</label>
          <input
            id="vencimento"
            name="vencimento"
            type="date"
            className="entrada"
            defaultValue={campos.vencimento}
            required
          />
        </div>

        {paga && (
          <>
            <div className="campo">
              <label htmlFor="pago_em">Data do pagamento</label>
              <input
                id="pago_em"
                name="pago_em"
                type="date"
                className="entrada"
                defaultValue={campos.pago_em}
                max={hoje}
                required
              />
            </div>

            <div className="campo">
              <label htmlFor="valor_pago">Valor pago (R$)</label>
              <input
                id="valor_pago"
                name="valor_pago"
                className="entrada numero"
                inputMode="numeric"
                defaultValue={campos.valor_pago}
                onChange={mascarar}
                autoComplete="off"
                required
              />
            </div>
          </>
        )}

        <CampoAnexo
          arquivo={arquivo}
          aoMudar={setArquivo}
          inicial={campos.anexo || null}
          enderecoDoAtual={`/contas/${id}/anexo`}
        />
      </div>

      <div className="form-acoes">
        <button
          type="submit"
          className="botao botao-principal"
          disabled={enviando}
        >
          {enviando ? "Salvando…" : "Salvar alterações"}
        </button>
        <Link href={voltarPara} className="botao">
          Voltar
        </Link>
      </div>
    </form>
  );
}
