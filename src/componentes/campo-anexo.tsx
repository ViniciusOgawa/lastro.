"use client";

import { FileText, Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import { TAMANHO_MAXIMO_DO_ANEXO, TIPOS_DE_ANEXO } from "@/lib/anexos";
import { extensaoDe } from "@/lib/enviar-anexo";

type Props = {
  /** Arquivo escolhido e ainda não enviado: só vai ao salvar o boleto. */
  arquivo: File | null;
  aoMudar: (arquivo: File | null) => void;
  /** Caminho de um anexo já salvo (na edição). */
  inicial?: string | null;
  /** Endereço para abrir o anexo já salvo. */
  enderecoDoAtual?: string;
  /** Chamado com cada foto aceita (PDF não), para ler os dados dela. */
  aoEscolherFoto?: (foto: File) => void;
  dica?: string;
};

/**
 * Foto ou PDF do boleto. Só guarda a escolha; quem envia o arquivo é
 * `salvarComAnexo`, quando o boleto é salvo.
 */
export function CampoAnexo({
  arquivo,
  aoMudar,
  inicial = null,
  enderecoDoAtual,
  aoEscolherFoto,
  dica = "No celular, dá para tirar a foto na hora.",
}: Props) {
  const [atual, setAtual] = useState(inicial);
  const [erro, setErro] = useState("");
  const seletor = useRef<HTMLInputElement>(null);

  function escolher(novo: File) {
    const extensao = extensaoDe(novo);
    if (!TIPOS_DE_ANEXO[extensao]) {
      setErro("Escolha uma foto (JPG, PNG, WEBP, HEIC) ou um PDF.");
      return;
    }
    // A foto é reduzida antes do envio; o PDF vai como está.
    if (extensao === "pdf" && novo.size > TAMANHO_MAXIMO_DO_ANEXO) {
      setErro("O arquivo passa de 10 MB.");
      return;
    }
    setErro("");
    aoMudar(novo);
    if (extensao !== "pdf") aoEscolherFoto?.(novo);
  }

  return (
    <div className="campo inteira">
      <span className="campo-rotulo">
        Foto ou PDF do boleto <span className="suave">(opcional)</span>
      </span>
      <input type="hidden" name="anexo" value={atual ?? ""} />
      <input
        ref={seletor}
        type="file"
        accept="application/pdf,image/*"
        className="so-leitor"
        tabIndex={-1}
        aria-hidden
        onChange={(evento) => {
          const novo = evento.target.files?.[0];
          evento.target.value = "";
          if (novo) escolher(novo);
        }}
      />

      {arquivo || atual ? (
        <div className="anexo-escolhido">
          <FileText className="icone" aria-hidden />
          {arquivo ? (
            <span>{arquivo.name}</span>
          ) : (
            <a href={enderecoDoAtual} target="_blank" rel="noreferrer">
              Ver anexo atual
            </a>
          )}
          <button
            type="button"
            className="botao botao-pequeno"
            onClick={() => seletor.current?.click()}
          >
            Trocar
          </button>
          <button
            type="button"
            className="botao botao-pequeno"
            aria-label="Remover anexo"
            onClick={() => {
              // Primeiro desfaz a escolha nova; depois, tira o anexo salvo.
              if (arquivo) aoMudar(null);
              else setAtual(null);
            }}
          >
            <X className="icone" aria-hidden />
          </button>
        </div>
      ) : (
        <div className="form-linha">
          <button
            type="button"
            className="botao"
            onClick={() => seletor.current?.click()}
          >
            <Paperclip className="icone" aria-hidden />
            Anexar arquivo
          </button>
        </div>
      )}
      {erro && (
        <span className="texto-erro" role="alert">
          {erro}
        </span>
      )}
      <span className="dica">{dica}</span>
    </div>
  );
}
