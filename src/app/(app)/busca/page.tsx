import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { CampoBeneficiario } from "@/componentes/campo-beneficiario";
import {
  itensDaPagina,
  lerPagina,
  Paginacao,
} from "@/componentes/paginacao";
import {
  COLUNAS_DA_CONTA,
  pluralDeContas,
  somarContas,
  TabelaDeContas,
  type Conta,
} from "@/componentes/tabela-de-contas";
import { lerBoleto } from "@/lib/boleto";
import { dataValida, formatarMoeda, hoje, lerValor } from "@/lib/formato";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/usuario";

export const metadata: Metadata = { title: "Buscar" };

/** Quantos boletos a busca traz, no máximo. */
const LIMITE = 500;

const SITUACOES = [
  { valor: "", rotulo: "Todas, menos canceladas" },
  { valor: "aberto", rotulo: "A vencer" },
  { valor: "atrasado", rotulo: "Atrasados" },
  { valor: "pago", rotulo: "Pagos" },
  { valor: "cancelado", rotulo: "Cancelados" },
];

/** Sem acentos e sem maiúsculas: "Confecções" e "confeccoes" batem. */
const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();

const primeiro = (valor: string | string[] | undefined) =>
  (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";

export default async function PaginaBusca({ searchParams }: PageProps<"/busca">) {
  await exigirUsuario();
  const p = await searchParams;
  const filtros = {
    b: primeiro(p.b),
    v: primeiro(p.v),
    c: primeiro(p.c).replace(/\D/g, ""),
    de: dataValida(primeiro(p.de)) ? primeiro(p.de) : "",
    ate: dataValida(primeiro(p.ate)) ? primeiro(p.ate) : "",
    s: SITUACOES.some((s) => s.valor === primeiro(p.s)) ? primeiro(p.s) : "",
  };
  const valorBuscado = filtros.v ? lerValor(filtros.v) : null;
  const buscou = Boolean(
    filtros.b || filtros.v || filtros.c || filtros.de || filtros.ate || filtros.s,
  );
  const dataDeHoje = hoje();

  const supabase = await criarClienteServidor();
  const { data: cadastrados } = await supabase
    .from("favorecidos")
    .select("id, nome")
    .order("nome");

  let boletos: Conta[] = [];
  let erro = "";
  let cortado = false;

  if (buscou) {
    if (filtros.v && valorBuscado === null) {
      erro = "Digite o valor como 1.250,00.";
    } else if (filtros.c && filtros.c.length < 5) {
      erro = "Digite pelo menos 5 números do código de barras.";
    } else {
      let consulta = supabase.from("contas").select(COLUNAS_DA_CONTA);

      // Beneficiário: qualquer parte do nome, sem diferenciar acentos.
      if (filtros.b) {
        const procurado = normalizar(filtros.b);
        const ids = (cadastrados ?? [])
          .filter((f) => normalizar(f.nome).includes(procurado))
          .map((f) => f.id);
        consulta = consulta.in("favorecido_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      }
      if (valorBuscado !== null) {
        consulta = consulta.or(`valor.eq.${valorBuscado},valor_pago.eq.${valorBuscado}`);
      }
      if (filtros.c) {
        // Um código completo (do leitor ou colado) vira a linha digitável,
        // que é como o sistema guarda; um pedaço é procurado como está.
        const completo = [44, 47, 48].includes(filtros.c.length)
          ? lerBoleto(filtros.c, dataDeHoje)
          : null;
        const procurado = completo && !("erro" in completo) ? completo.linha : filtros.c;
        consulta = consulta.like("codigo_barras", `%${procurado}%`);
      }
      if (filtros.de) consulta = consulta.gte("vencimento", filtros.de);
      if (filtros.ate) consulta = consulta.lte("vencimento", filtros.ate);

      if (filtros.s === "aberto") {
        consulta = consulta.eq("status", "aberta").gte("vencimento", dataDeHoje);
      } else if (filtros.s === "atrasado") {
        consulta = consulta.eq("status", "aberta").lt("vencimento", dataDeHoje);
      } else if (filtros.s === "pago") {
        consulta = consulta.eq("status", "paga");
      } else if (filtros.s === "cancelado") {
        consulta = consulta.eq("status", "cancelada");
      } else {
        consulta = consulta.neq("status", "cancelada");
      }

      const { data, error } = await consulta
        .order("vencimento", { ascending: false })
        .order("criado_em", { ascending: false })
        .limit(LIMITE + 1);
      if (error) {
        erro = "Não foi possível buscar. Tente de novo.";
      } else {
        boletos = (data ?? []) as unknown as Conta[];
        cortado = boletos.length > LIMITE;
        if (cortado) boletos = boletos.slice(0, LIMITE);
      }
    }
  }

  const pagina = lerPagina(primeiro(p.pagina), boletos.length);
  const parametros = new URLSearchParams(
    Object.entries(filtros).filter(([, valor]) => valor !== "") as [string, string][],
  );
  const enderecoDaPagina = (numero: number) => {
    const copia = new URLSearchParams(parametros);
    if (numero > 1) copia.set("pagina", String(numero));
    const texto = copia.toString();
    return texto ? `/busca?${texto}` : "/busca";
  };

  return (
    <>
      <div className="pagina-titulo">
        <div>
          <span className="sobretitulo">Boletos</span>
          <h1>Buscar</h1>
        </div>
      </div>

      <form action="/busca" method="get" className="caixa caixa-corpo espaco-abaixo">
        <div className="form-grade busca-filtros">
          <div className="campo inteira">
            <label htmlFor="b">Beneficiário</label>
            <CampoBeneficiario
              id="b"
              name="b"
              opcoes={(cadastrados ?? []).map((f) => f.nome)}
              defaultValue={filtros.b}
              placeholder="Qualquer parte do nome"
              obrigatorio={false}
              avisarNovo={false}
              autoFocus={!buscou}
            />
          </div>

          <div className="campo">
            <label htmlFor="v">Valor (R$)</label>
            <input
              id="v"
              name="v"
              className="entrada numero"
              inputMode="decimal"
              placeholder="1.250,00"
              defaultValue={filtros.v}
              autoComplete="off"
            />
          </div>

          <div className="campo">
            <label htmlFor="s">Situação</label>
            <select id="s" name="s" className="entrada" defaultValue={filtros.s}>
              {SITUACOES.map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.rotulo}
                </option>
              ))}
            </select>
          </div>

          <div className="campo">
            <label htmlFor="de">Vencimento de</label>
            <input id="de" name="de" type="date" className="entrada" defaultValue={filtros.de} />
          </div>

          <div className="campo">
            <label htmlFor="ate">Vencimento até</label>
            <input id="ate" name="ate" type="date" className="entrada" defaultValue={filtros.ate} />
          </div>

          <div className="campo inteira">
            <label htmlFor="c">Linha digitável ou código de barras</label>
            <input
              id="c"
              name="c"
              className="entrada numero"
              inputMode="numeric"
              placeholder="O código inteiro ou pelo menos 5 números da linha"
              defaultValue={filtros.c}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="form-acoes">
          <button type="submit" className="botao botao-principal">
            <Search className="icone" aria-hidden />
            Buscar
          </button>
          {buscou && (
            <Link href="/busca" className="botao">
              Limpar filtros
            </Link>
          )}
        </div>
      </form>

      {erro && (
        <p className="aviso aviso-erro" role="alert">
          {erro}
        </p>
      )}

      {!buscou && (
        <section className="caixa vazio">
          <h2>Encontre qualquer boleto</h2>
          <p>
            Use um ou mais filtros: parte do nome do beneficiário, o valor, a
            situação, um intervalo de vencimento ou números do código de barras.
          </p>
        </section>
      )}

      {buscou && !erro && (
        <section className="caixa">
          <div className="caixa-cabecalho lista-cabecalho">
            <span>
              {boletos.length === 0
                ? "Nenhum boleto encontrado"
                : `${pluralDeContas(boletos.length)} encontrado${boletos.length === 1 ? "" : "s"}`}
            </span>
            {boletos.length > 0 && (
              <span className="numero">{formatarMoeda(somarContas(boletos))}</span>
            )}
          </div>
          {boletos.length === 0 ? (
            <div className="vazio">
              <p>Tente com menos filtros ou outra parte do nome.</p>
            </div>
          ) : (
            <>
              <TabelaDeContas
                contas={itensDaPagina(boletos, pagina)}
                dataDeHoje={dataDeHoje}
                comAno
              />
              <Paginacao pagina={pagina} total={boletos.length} endereco={enderecoDaPagina} />
            </>
          )}
          {cortado && (
            <p className="suave caixa-corpo">
              Mostrando os {LIMITE} mais recentes. Use mais filtros para ver os
              outros.
            </p>
          )}
        </section>
      )}
    </>
  );
}
