/** Espaço de arquivos do Supabase onde ficam as fotos e PDFs dos boletos. */
export const ESPACO_DE_ANEXOS = "boletos";

/** Tamanho máximo de um anexo: 10 MB, o mesmo limite do espaço de arquivos. */
export const TAMANHO_MAXIMO_DO_ANEXO = 10 * 1024 * 1024;

export const TIPOS_DE_ANEXO: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
};

/** Caminho de um anexo: "AAAA-MM/<identificador>.<extensão>". */
export const CAMINHO_DE_ANEXO =
  /^\d{4}-\d{2}\/[0-9a-f-]{36}\.(pdf|jpg|jpeg|png|webp|heic)$/;
