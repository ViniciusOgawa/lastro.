import type { MetadataRoute } from "next";
import { NOME_DO_SISTEMA } from "@/componentes/marca";

/**
 * Manifesto do aplicativo: nome e ícones usados quando o sistema é instalado
 * ou adicionado à tela inicial do celular.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NOME_DO_SISTEMA,
    short_name: NOME_DO_SISTEMA,
    description: "Boletos, vendas e relatórios financeiros da empresa.",
    start_url: "/",
    display: "standalone",
    background_color: "#1f2329",
    theme_color: "#1f2329",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icones/icone-mascaravel-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
