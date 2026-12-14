"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { CampoAnexo } from "@/componentes/campo-anexo";
import { CampoBeneficiario } from "@/componentes/campo-beneficiario";
import { CampoCodigo } from "@/componentes/campo-codigo";
import type { LeituraDoBoleto } from "@/lib/boleto";
import { formatarValorDeCampo, mascararValor } from "@/lib/formato";
import { chaveMes, dataDoDia, diasNoMes, lerMes, nomeMes } from "@/lib/meses";
import { criarConta, type EstadoConta } from "../actions";

type Props = {
  beneficiarios: string[];
  /** "AAAA-MM": o mês travado dos boletos. */
  mesInicial: string;
  diaInicial: string;
  hoje: string;
};

const estadoInicial: EstadoConta = {};

const NOMES_DOS_MESES = Array.from({ length: 12 }, (_, indice) => {
  const nome = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2026, indice, 1)));
  return nome.charAt(0).toUpperCase() + nome.slice(1);
});

const diaDaSemana = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  timeZone: "UTC",
});

export function FormularioConta({
  beneficiarios,
  mesInicial,
  diaInicial,
  hoje,
}: Props) {
  const [estado, acao, enviando] = useActionState(criarConta, estadoInicial);
  const campos = estado.campos;

  // Para onde ir depois de salvar. O botão clicado grava aqui, porque
  // navegadores antigos não informam ao servidor qual botão enviou.
  const depois = useRef<HTMLInputElement>(null);
  const aoSalvar = (destino: "outra" | "mes") => {
    if (depois.current) depois.current.value = destino;
  };

  // Valor, mês e dia são controlados: a máscara reescreve o valor a cada
  // tecla, e tudo continua preenchido se o servidor devolver um erro.
  const [valor, setValor] = useState("");
  const [chave, setChave] = useState(mesInicial);
  const [trocandoMes, setTrocandoMes] = useState(false);
  const [dia, setDia] = useState(diaInicial);
  const [avisoDoMes, setAvisoDoMes] = useState("");

  // Código lido: preenche o valor e o vencimento. Se o boleto vence em outro
  // mês, o mês travado acompanha, com um aviso para a pessoa notar.
  function aoLerCodigo(leitura: LeituraDoBoleto) {
    if (leitura.valor !== null) setValor(formatarValorDeCampo(leitura.valor));
    if (leitura.vencimento) {
      const novo = leitura.vencimento.slice(0, 7);
      if (novo !== chave) {
        setChave(novo);
        setTrocandoMes(false);
        setAvisoDoMes(
          `O mês dos boletos mudou para ${nomeMes(lerMes(novo, leitura.vencimento))}, o do vencimento deste boleto.`,
        );
      } else {
        setAvisoDoMes("");
      }
      setDia(String(Number(leitura.vencimento.slice(8, 10))));
    }
  }

  const mes = lerMes(chave, `${mesInicial}-01`);
  const ultimoDia = diasNoMes(mes);
  const numeroDoDia = Number(dia);
  const diaValido =
    Number.isInteger(numeroDoDia) && numeroDoDia >= 1 && numeroDoDia <= ultimoDia;
  const vencimento = diaValido ? dataDoDia(mes, numeroDoDia) : "";

  const anoAtual = Number(mesInicial.slice(0, 4));
  const anos = [anoAtual - 1, anoAtual, anoAtual + 1, anoAtual + 2];

  return (
    <form action={acao} className="caixa caixa-corpo" aria-busy={enviando}>
      {estado.erro && (
        <p className="aviso aviso-erro espaco-abaixo" role="alert">
          {estado.erro}
        </p>
      )}

      {/* O mês fica travado para todos os boletos lançados em sequência. */}
      <div className="mes-travado espaco-abaixo">
        {trocandoMes ? (
          <>
            <div className="form-linha">
              <select
                className="entrada"
                aria-label="Mês"
                value={mes.mes}
                onChange={(evento) =>
                  setChave(
                    chaveMes({ ano: mes.ano, mes: Number(evento.target.value) }),
                  )
                }
              >
                {NOMES_DOS_MESES.map((nome, indice) => (
                  <option key={nome} value={indice + 1}>
                    {nome}
                  </option>
                ))}
              </select>
              <select
                className="entrada"
                aria-label="Ano"
                value={mes.ano}
                onChange={(evento) =>
                  setChave(
                    chaveMes({ ano: Number(evento.target.value), mes: mes.mes }),
                  )
                }
              >
                {anos.map((ano) => (
                  <option key={ano} value={ano}>
                    {ano}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="botao botao-principal botao-pequeno"
              onClick={() => setTrocandoMes(false)}
            >
              Travar mês
            </button>
          </>
        ) : (
          <>
            <div>
              <span className="mes-travado-rotulo">
                <Lock className="icone" aria-hidden /> Mês dos boletos
              </span>
              <strong className="mes-travado-nome">{nomeMes(mes)}</strong>
            </div>
            <button
              type="button"
              className="botao botao-pequeno"
              onClick={() => setTrocandoMes(true)}
            >
              Trocar mês
            </button>
          </>
        )}
      </div>

      {avisoDoMes && (
        <p className="aviso aviso-atencao espaco-abaixo" role="status">
          {avisoDoMes}
        </p>
      )}

      <div className="form-grade">
        <CampoCodigo hoje={hoje} aoLer={aoLerCodigo} autoFocus />

        <div className="campo inteira">
          <label htmlFor="beneficiario">Beneficiário</label>
          <CampoBeneficiario
            id="beneficiario"
            name="beneficiario"
            opcoes={beneficiarios}
            placeholder="Quem emitiu o boleto"
            defaultValue={campos?.beneficiario}
          />
          <span className="dica">
            Comece a digitar para escolher um já cadastrado. Se o nome for
            novo, ele é cadastrado sozinho.
          </span>
        </div>

        <div className="campo">
          <label htmlFor="valor">Valor (R$)</label>
          <input
            id="valor"
            name="valor"
            className="entrada numero"
            inputMode="numeric"
            placeholder="0,00"
            value={valor}
            onChange={(evento) => setValor(mascararValor(evento.target.value))}
            autoComplete="off"
            required
          />
        </div>

        <div className="campo">
          <label htmlFor="dia">Dia do vencimento</label>
          <input
            id="dia"
            type="number"
            className="entrada numero"
            inputMode="numeric"
            min={1}
            max={ultimoDia}
            step={1}
            placeholder={`1 a ${ultimoDia}`}
            value={dia}
            onChange={(evento) => setDia(evento.target.value.slice(0, 2))}
            autoComplete="off"
            required
          />
          <input type="hidden" name="vencimento" value={vencimento} />
          <span className="dica" aria-live="polite">
            {diaValido
              ? `Vence ${diaDaSemana.format(new Date(`${vencimento}T00:00:00Z`))}, ${vencimento.split("-").reverse().join("/")}.`
              : dia
                ? `${nomeMes(mes)} vai até o dia ${ultimoDia}.`
                : `Só o dia: o mês e o ano vêm de cima.`}
          </span>
        </div>

        <CampoAnexo />
      </div>

      <input ref={depois} type="hidden" name="depois" defaultValue="outra" />

      <div className="form-acoes">
        {/* O primeiro botão de envio é o que a tecla Enter aciona. */}
        <button
          type="submit"
          className="botao botao-principal"
          onClick={() => aoSalvar("outra")}
          disabled={enviando}
        >
          {enviando ? "Salvando…" : "Salvar e lançar outro"}
        </button>
        <button
          type="submit"
          className="botao"
          onClick={() => aoSalvar("mes")}
          disabled={enviando}
        >
          Salvar e ver o mês
        </button>
        <Link href={`/mes?mes=${chave}`} className="botao">
          Voltar
        </Link>
      </div>
    </form>
  );
}
