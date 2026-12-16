"use client";

import { FileText, Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import {
  ESPACO_DE_ANEXOS,
  TAMANHO_MAXIMO_DO_ANEXO,
  TIPOS_DE_ANEXO,
} from "@/lib/anexos";
import { criarClienteNavegador } from "@/lib/supabase/navegador";

type Estado =
  | { tipo: "vazio" }
  | { tipo: "enviando"; nome: string }
  | { tipo: "pronto"; nome: string; caminho: string }
  | { tipo: "erro"; texto: string };

type Props = {
  /** Caminho de um anexo já salvo (na edição). */
  inicial?: string | null;
  /** Endereço para abrir o anexo já salvo. */
  enderecoDoAtual?: string;
  /** Chamado com cada foto aceita (PDF não), para ler os dados dela. */
  aoEscolherFoto?: (foto: File) => void;
  dica?: string;
};

/**
 * Foto ou PDF do boleto. O arquivo vai direto do navegador para o espaço de
 * arquivos do Supabase; o formulário guarda só o caminho dele.
 */
export function CampoAnexo({
  inicial = null,
  enderecoDoAtual,
  aoEscolherFoto,
  dica = "No celular, dá para tirar a foto na hora.",
}: Props) {
  const [estado, setEstado] = useState<Estado>(
    inicial ? { tipo: "pronto", nome: "Anexo salvo", caminho: inicial } : { tipo: "vazio" },
  );
  const seletor = useRef<HTMLInputElement>(null);

  async function enviar(arquivo: File) {
    const extensao = arquivo.name.split(".").pop()?.toLowerCase() ?? "";
    const tipo = TIPOS_DE_ANEXO[extensao];
    if (!tipo) {
      setEstado({ tipo: "erro", texto: "Envie uma foto (JPG, PNG, WEBP, HEIC) ou um PDF." });
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_DO_ANEXO) {
      setEstado({ tipo: "erro", texto: "O arquivo passa de 10 MB." });
      return;
    }
    setEstado({ tipo: "enviando", nome: arquivo.name });
    if (extensao !== "pdf") aoEscolherFoto?.(arquivo);
    const mes = new Date().toISOString().slice(0, 7);
    const caminho = `${mes}/${crypto.randomUUID()}.${extensao}`;
    const { error } = await criarClienteNavegador()
      .storage.from(ESPACO_DE_ANEXOS)
      .upload(caminho, arquivo, { contentType: tipo, upsert: false });
    if (error) {
      setEstado({ tipo: "erro", texto: "Não foi possível enviar o arquivo. Tente de novo." });
      return;
    }
    setEstado({ tipo: "pronto", nome: arquivo.name, caminho });
  }

  const caminho = estado.tipo === "pronto" ? estado.caminho : "";
  const ehOAtual = Boolean(inicial) && caminho === inicial;

  return (
    <div className="campo inteira">
      <span className="campo-rotulo">
        Foto ou PDF do boleto <span className="suave">(opcional)</span>
      </span>
      <input type="hidden" name="anexo" value={caminho} />
      <input
        ref={seletor}
        type="file"
        accept="application/pdf,image/*"
        className="so-leitor"
        tabIndex={-1}
        aria-hidden
        onChange={(evento) => {
          const arquivo = evento.target.files?.[0];
          evento.target.value = "";
          if (arquivo) enviar(arquivo);
        }}
      />

      {estado.tipo === "pronto" ? (
        <div className="anexo-escolhido">
          <FileText className="icone" aria-hidden />
          {ehOAtual && enderecoDoAtual ? (
            <a href={enderecoDoAtual} target="_blank" rel="noreferrer">
              Ver anexo atual
            </a>
          ) : (
            <span>{estado.nome}</span>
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
            onClick={() => setEstado({ tipo: "vazio" })}
          >
            <X className="icone" aria-hidden />
          </button>
        </div>
      ) : (
        <div className="form-linha">
          <button
            type="button"
            className="botao"
            aria-busy={estado.tipo === "enviando"}
            disabled={estado.tipo === "enviando"}
            onClick={() => seletor.current?.click()}
          >
            <Paperclip className="icone" aria-hidden />
            {estado.tipo === "enviando" ? `Enviando ${estado.nome}…` : "Anexar arquivo"}
          </button>
          {estado.tipo === "erro" && <span className="texto-erro">{estado.texto}</span>}
        </div>
      )}
      <span className="dica">{dica}</span>
    </div>
  );
}
