import "server-only";

/**
 * Nome da empresa que usa o sistema, mostrado no menu. Vem da variável de
 * ambiente NOME_DA_EMPRESA; sem ela, o menu mostra só a marca do sistema.
 */
export const nomeDaEmpresa = (process.env.NOME_DA_EMPRESA ?? "").trim();
