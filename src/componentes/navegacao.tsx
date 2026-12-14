"use client";

import {
  Building2,
  CalendarDays,
  ChartColumn,
  House,
  Landmark,
  Search,
  ShoppingBag,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const itens = [
  { href: "/", rotulo: "Início", Icone: House },
  { href: "/mes", rotulo: "Mês", Icone: CalendarDays },
  { href: "/caixa", rotulo: "Caixa", Icone: Landmark },
  { href: "/vendas", rotulo: "Vendas", Icone: ShoppingBag },
  { href: "/relatorios", rotulo: "Relatórios", Icone: ChartColumn },
  { href: "/beneficiarios", rotulo: "Beneficiários", Icone: Building2 },
  { href: "/busca", rotulo: "Buscar", Icone: Search },
];

export function Navegacao() {
  const caminho = usePathname();
  const menu = useRef<HTMLElement>(null);

  // No celular o menu rola para os lados: a seção atual fica sempre à vista.
  useEffect(() => {
    menu.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [caminho]);

  return (
    <nav ref={menu} className="menu" aria-label="Seções">
      {itens.map(({ href, rotulo, Icone }) => {
        const atual =
          href === "/"
            ? caminho === "/" || caminho.startsWith("/contas")
            : caminho.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className="menu-item"
            aria-current={atual ? "page" : undefined}
          >
            <Icone className="icone" aria-hidden />
            {rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
