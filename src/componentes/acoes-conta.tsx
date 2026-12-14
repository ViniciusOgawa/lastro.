"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import {
  cancelarConta,
  desfazerPagamento,
  pagarConta,
} from "@/app/(app)/contas/actions";
import {
  formatarData,
  formatarMoeda,
  formatarValorDeCampo,
  mascararValor,
} from "@/lib/formato";
import type { EstadoAcao } from "./form-com-estado";

type Props = {
  conta: {
    id: string;
    descricao: string;
    valor: number;
    vencimento: string;
    paga: boolean;
  };
  hoje: string;
  /** A lista só mostra boletos em aberto: ao pagar, a linha sai dela. */
  pagarTiraDaLista?: boolean;
};

/**
 * Botões de uma conta na lista. Toda ação abre uma janela de confirmação,
 * para que um clique errado não mude nada.
 */
export function AcoesConta({ conta, hoje, pagarTiraDaLista = false }: Props) {
  const resumo = (
    <p className="janela-resumo">
      <strong>{conta.descricao}</strong>
      <span className="suave numero">
        {formatarMoeda(conta.valor)} · vence em{" "}
        {formatarData(conta.vencimento)}
      </span>
    </p>
  );

  // Quem edita pela lista de últimos lançados ou pela busca volta para ela
  // ao salvar, com os mesmos filtros.
  const caminho = usePathname();
  const busca = useSearchParams().toString();
  const volta =
    caminho === "/contas"
      ? "?volta=ultimos"
      : caminho === "/busca"
        ? `?volta=${encodeURIComponent(busca ? `/busca?${busca}` : "/busca")}`
        : "";
  const editar = (
    <Link href={`/contas/${conta.id}${volta}`} className="botao botao-pequeno">
      Editar
    </Link>
  );

  if (conta.paga) {
    return (
      <div className="acoes-linha">
        {editar}
        <Janela
          key="desfazer"
          rotulo="Desfazer"
          titulo="Desfazer pagamento"
          acao={desfazerPagamento}
          confirmar="Voltar para em aberto"
          efeito="processar"
        >
          <input type="hidden" name="id" value={conta.id} />
          {resumo}
          <p>O boleto volta a aparecer como em aberto.</p>
        </Janela>
      </div>
    );
  }

  return (
    <div className="acoes-linha">
      <Janela
        key="pagar"
        rotulo="Pagar"
        titulo="Marcar como paga"
        acao={pagarConta}
        confirmar="Confirmar pagamento"
        efeito={pagarTiraDaLista ? "sair" : "processar"}
        principal
      >
        <input type="hidden" name="id" value={conta.id} />
        {resumo}
        <div className="form-grade">
          <div className="campo">
            <label htmlFor={`pago-em-${conta.id}`}>Data do pagamento</label>
            <input
              id={`pago-em-${conta.id}`}
              name="pago_em"
              type="date"
              className="entrada"
              defaultValue={hoje}
              max={hoje}
              required
            />
          </div>
          <div className="campo">
            <label htmlFor={`valor-pago-${conta.id}`}>Valor pago (R$)</label>
            <input
              id={`valor-pago-${conta.id}`}
              name="valor_pago"
              className="entrada numero"
              inputMode="numeric"
              defaultValue={formatarValorDeCampo(conta.valor)}
              onChange={(evento) => {
                evento.target.value = mascararValor(evento.target.value);
              }}
              autoComplete="off"
              required
            />
          </div>
        </div>
        <p className="suave dica-janela">
          Altere o valor se houve juros ou desconto.
        </p>
      </Janela>

      {editar}

      <Janela
        key="cancelar"
        rotulo="Cancelar"
        titulo="Cancelar boleto"
        acao={cancelarConta}
        confirmar="Cancelar este boleto"
        efeito="sair"
        perigo
      >
        <input type="hidden" name="id" value={conta.id} />
        {resumo}
        <p>
          O boleto sai da lista e dos totais. Use para lançamentos feitos por
          engano ou boletos que não serão pagos.
        </p>
      </Janela>
    </div>
  );
}

type JanelaProps = {
  rotulo: string;
  titulo: string;
  confirmar: string;
  acao: (anterior: EstadoAcao, formData: FormData) => Promise<EstadoAcao>;
  principal?: boolean;
  perigo?: boolean;
  /**
   * O que a linha da tabela faz enquanto o servidor responde: "sair" esmaece
   * e desliza (ela vai sumir da lista); "processar" só fica mais clara.
   */
  efeito: "sair" | "processar";
  children: ReactNode;
};

/** Botão que abre uma janela com um formulário de confirmação. */
function Janela({
  rotulo,
  titulo,
  confirmar,
  acao,
  principal,
  perigo,
  efeito,
  children,
}: JanelaProps) {
  const janela = useRef<HTMLDialogElement>(null);
  const [estado, enviar, enviando] = useActionState(acao, {});
  const linha = useRef<HTMLTableRowElement | null>(null);
  const classe = efeito === "sair" ? "linha-saindo" : "linha-processando";

  // Se a ação falhar, a linha volta ao normal e a janela reabre com o erro.
  useEffect(() => {
    if (!estado.erro) return;
    linha.current?.classList.remove(classe);
    if (!janela.current?.open) janela.current?.showModal();
  }, [estado, classe]);

  // A linha pode continuar na tela com outro estado (paga, por exemplo):
  // tira a classe quando esta janela deixa de existir.
  useEffect(() => () => linha.current?.classList.remove(classe), [classe]);

  function aoConfirmar(evento: React.FormEvent<HTMLFormElement>) {
    linha.current = evento.currentTarget.closest("tr");
    linha.current?.classList.add(classe);
    janela.current?.close();
  }

  // Quando a ação dá certo, a lista é recarregada e a linha muda de estado
  // ou some: a janela é desmontada e fecha. Cada janela tem uma chave própria
  // para o React não reaproveitar a janela aberta de "Pagar" como "Desfazer".
  return (
    <>
      <button
        type="button"
        className={`botao botao-pequeno ${principal ? "botao-principal" : ""} ${perigo ? "botao-perigo" : ""}`}
        onClick={() => janela.current?.showModal()}
      >
        {rotulo}
      </button>

      <dialog ref={janela} className="janela" aria-label={titulo}>
        <form action={enviar} onSubmit={aoConfirmar} aria-busy={enviando}>
          <div className="caixa-cabecalho">{titulo}</div>
          <div className="caixa-corpo janela-corpo">
            {children}
            {estado.erro && (
              <p className="aviso aviso-erro" role="alert">
                {estado.erro}
              </p>
            )}
          </div>
          <div className="janela-acoes">
            <button
              type="button"
              className="botao"
              onClick={() => janela.current?.close()}
            >
              Voltar
            </button>
            <button
              type="submit"
              className={`botao ${perigo ? "botao-perigo-cheio" : "botao-principal"}`}
              disabled={enviando}
            >
              {enviando ? "Salvando…" : confirmar}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
