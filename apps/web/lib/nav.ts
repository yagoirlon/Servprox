// Shared navigation and auth helpers used by Sidebar, MobileNav, and CommandPalette.
// OpenFieldPro is an open-source field-service operations platform with appliance-service workflows.

export interface NavLink {
  href: string;
  label: string;
  icon: string;
}

export interface NavSection {
  label: string;
  links: NavLink[];
}

export const NAV_SECTIONS: NavSection[] = [
  { label: "ServProx Marketplace", links: [{href:"/marketplace",label:"Meu perfil e anúncios",icon:"★"},{href:"/servicos",label:"Buscar profissionais",icon:"⌕"}] },
  {
    label: "Atendimento",
    links: [
      { href: "/", label: "Hoje", icon: "◈" },
      { href: "/jobs/new", label: "Novo serviço", icon: "＋" },
      { href: "/jobs", label: "Ordens de serviço", icon: "⊞" },
      { href: "/diagnostics", label: "Diagnóstico", icon: "⌁" },
    ],
  },
  {
    label: "Operações",
    links: [
      { href: "/dispatch", label: "Painel de equipes", icon: "⇄" },
      { href: "/schedule", label: "Agenda", icon: "◐" },
      { href: "/closeout", label: "Encerramento de serviços", icon: "✓" },
      { href: "/pipeline", label: "Funil de vendas", icon: "⊟" },
      { href: "/customers", label: "Clientes e equipamentos", icon: "⊕" },
      { href: "/estimates", label: "Orçamentos", icon: "◷" },
      { href: "/invoices", label: "Faturas e pagamentos", icon: "◎" },
      { href: "/recebimentos", label: "Meus recebimentos", icon: "＄" },
      { href: "/service-plans", label: "Planos de serviço", icon: "◌" },
      { href: "/documents", label: "Documentos", icon: "▤" },
      { href: "/price-book", label: "Tabela de preços", icon: "⊡" },
    ],
  },
  {
    label: "Qualidade",
    links: [
      { href: "/diagnostic-library", label: "Biblioteca de diagnóstico", icon: "⌘" },
      { href: "/coverage", label: "Cobertura e qualidade", icon: "◇" },
      { href: "/reviews", label: "Avaliações", icon: "★" },
      { href: "/reports", label: "Relatórios", icon: "◫" },
    ],
  },
  {
    label: "Sistema",
    links: [
      { href: "/integrations", label: "Integrações", icon: "⧉" },
      { href: "/settings", label: "Configurações", icon: "⚙" },
    ],
  },
];

export const NAV_LINKS: NavLink[] = NAV_SECTIONS.flatMap((section) => section.links);

export function activeNavHref(pathname: string): string | null {
  const matches = NAV_LINKS.filter(({ href }) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`),
  );
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null;
}

export function decodeJwt(token: string): { name?: string; email?: string; role?: string } | null {
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return null;
  }
}
