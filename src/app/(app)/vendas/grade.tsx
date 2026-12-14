"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  formatarDiaMes,
  formatarMoeda,
  lerValor,
  mascararValor,
} from "@/lib/formato";
import {
  FORMAS,
  LINHA_VAZIA,
  type Forma,
  type LinhaDeVenda,
} from "@/lib/vendas";
import { salvarVendas } from "./actions";

type Estado = { tipo: "salvando" | "salvo" } | { tipo: "erro"; texto: string };

type Props = {
  /** Os dias a preencher, "AAAA-MM-DD", em ordem. */
  dias: string[];
  hoje: string;
  iniciais: Record<string, LinhaDeVenda>;
};

const diaDaSemana = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  timeZone: "UTC",
});

const nomeDoDia = (dia: string) =>
  diaDaSemana.format(new Date(`${dia}T00:00:00Z`)).replace(".", "");

const totalDaLinha = (linha: LinhaDeVenda) =>
  FORMAS.reduce((total, { chave }) => total + (lerValor(linha[chave]) ?? 0), 0);

const iguais = (a: LinhaDeVenda, b: LinhaDeVenda) =>
  a.fechado === b.fechado && FORMAS.every(({ chave }) => a[chave] === b[chave]);

const vazia = (linha: LinhaDeVenda) => iguais(linha, LINHA_VAZIA);

/** Leva o cursor ao próximo campo; no último, sai dele para salvar. */
function irParaOProximo(campo: HTMLInputElement) {
  const campos = [
    ...(campo
      .closest("table")
      ?.querySelectorAll<HTMLInputElement>("input:not(:disabled)") ?? []),
  ];
  const proximo = campos[campos.indexOf(campo) + 1];
  if (proximo) {
    proximo.focus();
    proximo.select();
  } else {
    campo.blur();
  }
}

/**
 * Uma linha por dia. Cada linha é salva sozinha quando o cursor sai dela, e só
 * se algo mudou.
 */
export function GradeDeVendas({ dias, hoje, iniciais }: Props) {
  const [linhas, setLinhas] = useState(iniciais);
  const [salvas, setSalvas] = useState(iniciais);
  const [estados, setEstados] = useState<Record<string, Estado>>({});
  const tabela = useRef<HTMLTableElement>(null);

  const linhaDe = (dia: string) => linhas[dia] ?? LINHA_VAZIA;
  const salvaDe = (dia: string) => salvas[dia] ?? LINHA_VAZIA;

  // No computador, começa no dia de hoje. No celular isso abriria o teclado.
  useEffect(() => {
    if (!window.matchMedia("(min-width: 40rem)").matches) return;
    tabela.current
      ?.querySelector<HTMLInputElement>("[data-hoje] input:not(:disabled)")
      ?.focus();
  }, []);

  // Avisa antes de fechar a aba com um dia ainda não salvo.
  const pendente = dias.some((dia) => !iguais(linhaDe(dia), salvaDe(dia)));
  useEffect(() => {
    if (!pendente) return;
    const avisar = (evento: BeforeUnloadEvent) => evento.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [pendente]);

  const mudarEstado = (dia: string, estado: Estado) =>
    setEstados((atuais) => ({ ...atuais, [dia]: estado }));

  async function salvar(dia: string, linha: LinhaDeVenda) {
    mudarEstado(dia, { tipo: "salvando" });
    try {
      const { erro } = await salvarVendas(dia, linha);
      if (erro) {
        mudarEstado(dia, { tipo: "erro", texto: erro });
        return;
      }
      setSalvas((atuais) => ({ ...atuais, [dia]: linha }));
      mudarEstado(dia, { tipo: "salvo" });
    } catch {
      mudarEstado(dia, { tipo: "erro", texto: "Sem conexão." });
    }
  }

  function mudarValor(dia: string, forma: Forma, texto: string) {
    setLinhas((atuais) => ({
      ...atuais,
      [dia]: { ...(atuais[dia] ?? LINHA_VAZIA), [forma]: mascararValor(texto) },
    }));
  }

  function mudarFechado(dia: string, fechado: boolean) {
    const linha = { ...LINHA_VAZIA, fechado };
    setLinhas((atuais) => ({ ...atuais, [dia]: linha }));
    salvar(dia, linha);
  }

  const totalDaForma = (forma: Forma) =>
    dias.reduce((soma, dia) => soma + (lerValor(linhaDe(dia)[forma]) ?? 0), 0);
  const totalDoMes = dias.reduce(
    (soma, dia) => soma + totalDaLinha(linhaDe(dia)),
    0,
  );
  const comVenda = dias.filter((dia) => totalDaLinha(linhaDe(dia)) > 0).length;
  const semRegistro = dias.filter(
    (dia) => dia < hoje && vazia(linhaDe(dia)),
  ).length;

  return (
    <>
      <dl className="resumo">
        <div className="caixa resumo-item">
          <dt>Vendas do mês</dt>
          <dd className="numero">{formatarMoeda(totalDoMes)}</dd>
          <dd className="resumo-detalhe">
            {comVenda === 1 ? "1 dia com venda" : `${comVenda} dias com venda`}
          </dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Média por dia</dt>
          <dd className="numero">
            {formatarMoeda(comVenda ? totalDoMes / comVenda : 0)}
          </dd>
          <dd className="resumo-detalhe">nos dias com venda</dd>
        </div>
        <div className="caixa resumo-item">
          <dt>Dias sem registro</dt>
          <dd className="numero">{semRegistro}</dd>
          <dd className="resumo-detalhe">até ontem</dd>
        </div>
      </dl>

      <section className="caixa tabela-rolagem">
        <table ref={tabela} className="tabela tabela-vendas">
          <thead>
            <tr>
              <th>Dia</th>
              {FORMAS.map(({ chave, rotulo }) => (
                <th key={chave} className="direita">
                  {rotulo}
                </th>
              ))}
              <th className="direita">Total</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {dias.map((dia) => {
              const linha = linhaDe(dia);
              const estado = estados[dia];
              const alterada = !iguais(linha, salvaDe(dia));
              return (
                <tr
                  key={dia}
                  data-hoje={dia === hoje ? "" : undefined}
                  onBlur={(evento) => {
                    // Passar de um campo a outro da mesma linha não salva.
                    if (evento.currentTarget.contains(evento.relatedTarget)) {
                      return;
                    }
                    if (alterada) salvar(dia, linha);
                  }}
                >
                  <td className="numero sem-quebra v-dia">
                    <strong>{formatarDiaMes(dia)}</strong>{" "}
                    <span className="suave">{nomeDoDia(dia)}</span>
                  </td>
                  {FORMAS.map(({ chave, rotulo }) => (
                    <td key={chave} className="v-valor" data-rotulo={rotulo}>
                      <input
                        className="entrada numero"
                        inputMode="numeric"
                        aria-label={`${rotulo} em ${formatarDiaMes(dia)}`}
                        placeholder={linha.fechado ? "" : "0,00"}
                        value={linha[chave]}
                        disabled={linha.fechado}
                        onChange={(evento) =>
                          mudarValor(dia, chave, evento.target.value)
                        }
                        onKeyDown={(evento) => {
                          if (evento.key !== "Enter") return;
                          evento.preventDefault();
                          irParaOProximo(evento.currentTarget);
                        }}
                        autoComplete="off"
                      />
                    </td>
                  ))}
                  <td className="direita numero v-total">
                    <strong>{formatarMoeda(totalDaLinha(linha))}</strong>
                  </td>
                  <td className="v-situacao">
                    <div className="v-situacao-dentro">
                      <span role="status">
                        <Situacao
                          estado={estado}
                          alterada={alterada}
                          linha={linha}
                          hoje={dia === hoje}
                        />
                      </span>
                      {estado?.tipo === "erro" && alterada ? (
                        <button
                          type="button"
                          className="botao botao-pequeno"
                          onClick={() => salvar(dia, linha)}
                        >
                          Tentar de novo
                        </button>
                      ) : linha.fechado ? (
                        <button
                          type="button"
                          className="botao botao-pequeno"
                          onClick={() => mudarFechado(dia, false)}
                        >
                          Abrir
                        </button>
                      ) : (
                        vazia(linha) &&
                        !alterada && (
                          <button
                            type="button"
                            className="botao botao-pequeno"
                            onClick={() => mudarFechado(dia, true)}
                          >
                            Fechado
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className="v-dia sem-quebra">Total</td>
              {FORMAS.map(({ chave, rotulo }) => (
                <td
                  key={chave}
                  className="direita numero v-valor"
                  data-rotulo={rotulo}
                >
                  {formatarMoeda(totalDaForma(chave))}
                </td>
              ))}
              <td className="direita numero v-total">
                {formatarMoeda(totalDoMes)}
              </td>
              <td className="v-situacao" />
            </tr>
          </tfoot>
        </table>
      </section>
    </>
  );
}

function Situacao({
  estado,
  alterada,
  linha,
  hoje,
}: {
  estado: Estado | undefined;
  alterada: boolean;
  linha: LinhaDeVenda;
  hoje: boolean;
}) {
  if (estado?.tipo === "salvando") {
    return <span className="etiqueta etiqueta-neutra">Salvando…</span>;
  }
  if (estado?.tipo === "erro" && alterada) {
    return <span className="etiqueta etiqueta-vermelha">{estado.texto}</span>;
  }
  if (alterada) {
    return <span className="etiqueta etiqueta-amarela">Não salvo</span>;
  }
  if (linha.fechado) {
    return <span className="etiqueta etiqueta-neutra">Fechado</span>;
  }
  if (!vazia(linha)) {
    // Logo depois de salvar, o visto se desenha; ao abrir a tela, não.
    return (
      <span className="etiqueta etiqueta-verde etiqueta-com-icone">
        {estado?.tipo === "salvo" && (
          <Check className="icone visto-animado" aria-hidden />
        )}
        Salvo
      </span>
    );
  }
  return hoje ? (
    <span className="etiqueta etiqueta-neutra">Hoje</span>
  ) : (
    <span className="etiqueta etiqueta-amarela">Sem registro</span>
  );
}
