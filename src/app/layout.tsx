import type { Metadata } from "next";
import { Barlow } from "next/font/google";
import { NOME_DO_SISTEMA } from "@/componentes/marca";
import "./globals.css";

// Fonte do logotipo (licença SIL OFL, que permite uso em logo).
const fonteDaMarca = Barlow({
  weight: "600",
  subsets: ["latin"],
  variable: "--fonte-marca",
});

export const metadata: Metadata = {
  title: {
    default: NOME_DO_SISTEMA,
    template: `%s · ${NOME_DO_SISTEMA}`,
  },
  description: "Boletos, vendas e relatórios financeiros da empresa.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={fonteDaMarca.variable}>
      <body>{children}</body>
    </html>
  );
}
