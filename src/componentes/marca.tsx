/** Nome do sistema, usado em títulos e textos. */
export const NOME_DO_SISTEMA = "Lastro";

/**
 * Logotipo do Lastro: o nome em minúsculas, na fonte Barlow, seguido de um
 * ponto quadrado na cor da marca, como o ponto final de uma conta fechada.
 */
export function Marca() {
  return (
    <span className="marca" aria-label={NOME_DO_SISTEMA} role="img">
      <span className="marca-nome" aria-hidden>
        lastro
      </span>
      <span className="marca-ponto" aria-hidden />
    </span>
  );
}
