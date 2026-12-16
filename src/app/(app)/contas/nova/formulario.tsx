"use client";

import Link from "next/link";
import { LoaderCircle, Lock } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { CampoAnexo } from "@/componentes/campo-anexo";
import { CampoBeneficiario } from "@/componentes/campo-beneficiario";
import { CampoCodigo } from "@/componentes/campo-codigo";
import {
  diaDoMomento,
  formatarData,
  formatarValorDeCampo,
  mascararValor,
} from "@/lib/formato";
import { salvarComAnexo } from "@/lib/enviar-anexo";
import { lerFoto } from "@/lib/foto";
import { acharBeneficiario } from "@/lib/leitura";
import { chaveMes, dataDoDia, diasNoMes, lerMes, nomeMes } from "@/lib/meses";
import { criarConta, type EstadoConta } from "../actions";

type Props = {
  beneficiarios: string[];
  /** "AAAA-MM": o mês travado dos boletos. */
  mesInicial: string;
  diaInicial: string;
  hoje: string;
  /** A leitura da foto pela IA está ligada (há uma chave no servidor). */
  leFoto: boolean;
};

/** O que a foto preencheu; `vez` recria os campos com os valores lidos. */
type Lido = {
  vez: number;
  linha: string;
  beneficiario: string;
  /** Mês que estava travado antes da foto, para desfazer a leitura. */
  mesAntes: string;
};

type EstadoDaFoto =
  | { tipo: "nada" }
  | { tipo: "lendo" }
  | { tipo: "lida"; avisos: string[] }
  | { tipo: "erro"; texto: string };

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
  leFoto,
}: Props) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [estado, acao, enviando] = useActionState(
    (anterior: EstadoConta, formData: FormData) =>
      salvarComAnexo(criarConta, arquivo, anterior, formData),
    estadoInicial,
  );
  const campos = estado.campos;

  // Para onde ir depois de salvar. O botão clicado grava aqui, porque
  // navegadores antigos não informam ao servidor qual botão enviou.
  const depois = useRef<HTMLInputElement>(null);
  const aoSalvar = (destino: "outra" | "mes") => {
    if (depois.current) depois.current.value = destino;
  };
  // Preenchido só pelo botão "Salvar mesmo assim" do aviso de repetido.
  const confirmado = useRef<HTMLInputElement>(null);

  // Valor, mês e dia são controlados: a máscara reescreve o valor a cada
  // tecla, e tudo continua preenchido se o servidor devolver um erro.
  const [valor, setValor] = useState("");
  const [chave, setChave] = useState(mesInicial);
  const [trocandoMes, setTrocandoMes] = useState(false);
  const [dia, setDia] = useState(diaInicial);
  const [avisoDoMes, setAvisoDoMes] = useState("");

  // Código lido: preenche o valor e o vencimento. Se o boleto vence em outro
  // mês, o mês travado acompanha, com um aviso para a pessoa notar.
  function aoLerCodigo(
    leitura: { valor: number | null; vencimento: string | null },
    mesAtual = chave,
  ) {
    if (leitura.valor !== null) setValor(formatarValorDeCampo(leitura.valor));
    if (leitura.vencimento) {
      const novo = leitura.vencimento.slice(0, 7);
      setChave(novo);
      if (novo !== mesAtual) {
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

  const [foto, setFoto] = useState<EstadoDaFoto>({ tipo: "nada" });
  const [lido, setLido] = useState<Lido>({
    vez: 0,
    linha: "",
    beneficiario: "",
    mesAntes: mesInicial,
  });
  const leituraAtual = useRef<AbortController>(null);
  useEffect(() => () => leituraAtual.current?.abort(), []);

  // Foto escolhida: a IA lê, o servidor confere pela linha digitável e os
  // campos são preenchidos para a pessoa revisar. Nada é salvo sozinho.
  async function aoEscolherFoto(arquivo: File) {
    leituraAtual.current?.abort();
    const controle = new AbortController();
    leituraAtual.current = controle;
    setFoto({ tipo: "lendo" });
    // Os dados da foto anterior saem já: se esta falhar, não podem ficar na
    // tela junto com a foto nova. O que foi digitado à mão continua.
    const mesAntes = lido.vez > 0 ? lido.mesAntes : chave;
    if (lido.vez > 0) {
      setLido({ vez: lido.vez + 1, linha: "", beneficiario: "", mesAntes });
      setChave(mesAntes);
      setValor("");
      setDia("");
      setAvisoDoMes("");
    }
    const resposta = await lerFoto(arquivo, controle.signal);
    // Cancelada, ou trocada por outra foto enquanto lia.
    if (controle.signal.aborted) return;
    if ("erro" in resposta) {
      setFoto({ tipo: "erro", texto: resposta.erro });
      return;
    }

    const avisos = [...resposta.avisos];
    let beneficiario = resposta.beneficiario ?? "";
    if (beneficiario) {
      const cadastrado = acharBeneficiario(beneficiario, beneficiarios);
      if (!cadastrado) {
        avisos.push(
          `"${beneficiario}" ainda não está cadastrado. Confira o nome antes de salvar.`,
        );
      } else {
        if (cadastrado.toLowerCase() !== beneficiario.toLowerCase()) {
          avisos.push(`A foto diz "${beneficiario}"; usei o cadastrado "${cadastrado}".`);
        }
        beneficiario = cadastrado;
      }
    }
    // Troca tudo: o que esta foto não trouxe fica em branco, para conferir.
    setLido((atual) => ({
      vez: atual.vez + 1,
      linha: resposta.linha ?? "",
      beneficiario,
      mesAntes,
    }));
    setValor("");
    setDia("");
    setAvisoDoMes("");
    aoLerCodigo(resposta, mesAntes);
    setFoto({ tipo: "lida", avisos });
  }

  function cancelarLeitura() {
    leituraAtual.current?.abort();
    setFoto({ tipo: "nada" });
  }

  const lendo = foto.tipo === "lendo";
  const mes = lerMes(chave, `${mesInicial}-01`);
  const ultimoDia = diasNoMes(mes);
  const numeroDoDia = Number(dia);
  const diaValido =
    Number.isInteger(numeroDoDia) && numeroDoDia >= 1 && numeroDoDia <= ultimoDia;
  const vencimento = diaValido ? dataDoDia(mes, numeroDoDia) : "";

  // O aviso some se a pessoa mudar o valor ou a data depois dele.
  const repetido =
    !lendo && campos?.valor === valor && campos.vencimento === vencimento
      ? estado.repetido
      : undefined;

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
        <CampoAnexo
          arquivo={arquivo}
          aoMudar={setArquivo}
          aoEscolherFoto={leFoto ? aoEscolherFoto : undefined}
          dica={
            leFoto
              ? "A foto preenche os campos sozinha; confira antes de salvar. No celular, dá para tirar na hora."
              : undefined
          }
        />

        {foto.tipo !== "nada" && (
          <div className="inteira" aria-live="polite">
            {foto.tipo === "lendo" && (
              <div className="aviso aviso-leitura">
                <LoaderCircle className="icone girando" aria-hidden />
                <span>Lendo o boleto…</span>
                <button
                  type="button"
                  className="botao botao-pequeno"
                  onClick={cancelarLeitura}
                >
                  Cancelar
                </button>
              </div>
            )}
            {foto.tipo === "erro" && <p className="aviso aviso-erro">{foto.texto}</p>}
            {foto.tipo === "lida" &&
              (foto.avisos.length === 0 ? (
                <p className="aviso aviso-sucesso">
                  Boleto lido, e o código confere. Revise e salve.
                </p>
              ) : (
                <div className="aviso aviso-atencao">
                  <strong>Boleto lido. Confira:</strong>
                  <ul className="lista-de-avisos">
                    {foto.avisos.map((aviso) => (
                      <li key={aviso}>{aviso}</li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}

        <CampoCodigo
          key={`codigo-${lido.vez}`}
          hoje={hoje}
          aoLer={aoLerCodigo}
          defaultValue={lido.linha}
          autoFocus={lido.vez === 0}
        />

        <div className="campo inteira">
          <label htmlFor="beneficiario">Beneficiário</label>
          <CampoBeneficiario
            key={`beneficiario-${lido.vez}`}
            id="beneficiario"
            name="beneficiario"
            opcoes={beneficiarios}
            placeholder="Quem emitiu o boleto"
            defaultValue={lido.vez > 0 ? lido.beneficiario : campos?.beneficiario}
            autoFocus={lido.vez > 0}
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
      </div>

      <input ref={depois} type="hidden" name="depois" defaultValue="outra" />
      <input ref={confirmado} type="hidden" name="confirmado" defaultValue="" />

      <div className="form-acoes">
        {/* O primeiro botão de envio é o que a tecla Enter aciona. */}
        <button
          type="submit"
          className="botao botao-principal"
          onClick={() => aoSalvar("outra")}
          disabled={enviando || lendo}
        >
          {enviando ? "Salvando…" : "Salvar e lançar outro"}
        </button>
        <button
          type="submit"
          className="botao"
          onClick={() => aoSalvar("mes")}
          disabled={enviando || lendo}
        >
          Salvar e ver o mês
        </button>
        <Link href={`/mes?mes=${chave}`} className="botao">
          Voltar
        </Link>
      </div>

      {/* Depois dos botões: o Enter nunca aciona o "Salvar mesmo assim". */}
      {repetido && (
        <div className="aviso aviso-atencao espaco-acima" role="alert">
          <strong>Este boleto pode já estar lançado.</strong>
          <p>
            {repetido.beneficiario}, R$ {valor}, vencimento em{" "}
            {formatarData(vencimento)}:
          </p>
          <ul className="lista-de-avisos">
            {repetido.boletos.map((boleto) => (
              <li key={boleto.id}>
                Lançado em {formatarData(diaDoMomento(boleto.lancadoEm))},{" "}
                {boleto.pago ? "já pago" : "em aberto"}.{" "}
                <a href={`/contas/${boleto.id}`} target="_blank" rel="noreferrer">
                  Ver boleto
                </a>
              </li>
            ))}
          </ul>
          <p>Salve só se for outro boleto com os mesmos dados.</p>
          <button
            type="submit"
            className="botao espaco-acima"
            disabled={enviando}
            onClick={() => {
              aoSalvar(repetido.depois);
              if (confirmado.current) confirmado.current.value = repetido.chave;
            }}
          >
            Salvar mesmo assim
          </button>
        </div>
      )}
    </form>
  );
}
