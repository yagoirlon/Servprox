"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ServProxLogo } from "@/components/servprox-logo";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV_SECTIONS, activeNavHref } from "@/lib/nav";
import { useTheme } from "@/components/theme-provider";
import { useSessionUser } from "@/lib/use-session-user";

export function MobileNav() {
  const pathname = usePathname();
  const currentNavHref = activeNavHref(pathname);
  const { theme, toggle } = useTheme();
  const { user, loading, signingOut, signOut } = useSessionUser();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed left-0 top-0 z-30 flex h-12 w-12 items-center justify-center rounded-lg text-fg-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 md:hidden"
        aria-label="Abrir menu de navegação"
      >
        <svg width="20" height="16" viewBox="0 0 20 16" fill="none">
          <rect y="0" width="20" height="2" rx="1" fill="currentColor" />
          <rect y="7" width="20" height="2" rx="1" fill="currentColor" />
          <rect y="14" width="20" height="2" rx="1" fill="currentColor" />
        </svg>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed bottom-0 left-0 top-0 z-50 flex w-72 flex-col border-r border-border bg-surface-50 shadow-2xl transition-transform duration-300 ease-out md:hidden",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!open}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-5">
          <div className="flex flex-col items-start justify-center">
            <ServProxLogo size="compact" />
            <span className="pl-10 text-[10px] leading-3 text-fg-dim">Gestão de serviços</span>
          </div>
          <button onClick={() => setOpen(false)} className="p-1 text-fg-muted hover:text-fg" aria-label="Fechar menu de navegação">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 3L13 13M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label} className="mb-5 last:mb-0">
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-fg-dim">{section.label}</p>
              <div className="flex flex-col gap-1">
                {section.links.map(({ href, label, icon }) => {
                  const active = currentNavHref === href;
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-3 text-sm no-underline transition-all duration-150",
                        active
                          ? "bg-accent font-medium text-white"
                          : "text-fg-muted hover:bg-surface-300 hover:text-fg",
                      )}
                    >
                      <span aria-hidden="true" className="w-5 text-center text-base">{icon}</span>
                      {label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="shrink-0 px-5 py-2 text-[10px] text-fg-dim">
          Base: OpenFieldPro · <a href="https://github.com/yagoirlon/Servprox" className="underline">Código-fonte (AGPL-3.0)</a>
        </div>

        <div className="shrink-0 border-t border-border p-3">
          <button
            onClick={() => {
              toggle();
              setOpen(false);
            }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-lg border-none bg-transparent px-3 py-3 text-sm text-fg-muted transition-all duration-150 hover:bg-surface-300 hover:text-fg"
          >
            <span className="w-5 text-center text-base">{theme === "dark" ? "☀" : "☾"}</span>
            {theme === "dark" ? "Modo claro" : "Modo escuro"}
          </button>
        </div>

        <div className="shrink-0 border-t border-border p-3">
          {loading ? (
            <div className="px-3 py-3 text-xs text-fg-dim">Carregando sessão…</div>
          ) : user ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3 px-3 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-white">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg-muted">{user.name}</span>
                  <span className="block text-[10px] capitalize text-fg-dim">{({ owner: "Responsável", dispatcher: "Coordenador", technician: "Técnico" } as Record<string, string>)[user.role] ?? "Membro da equipe"}</span>
                </div>
              </div>
            <Link href="/seguranca?tipo=prestador&modo=conta" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-fg-muted no-underline hover:bg-surface-300 hover:text-fg"><span aria-hidden="true" className="w-5 text-center">◈</span>Segurança da conta</Link>
              <button
                type="button"
                onClick={() => void signOut()}
                disabled={signingOut}
                className="flex w-full items-center gap-3 rounded-lg border-none bg-transparent px-3 py-3 text-sm text-fg-muted transition-colors hover:bg-surface-300 hover:text-fg disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="w-5 text-center">↪</span>
                {signingOut ? "Saindo…" : "Sair"}
              </button>
            </div>
          ) : (
            <Link href="/login" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-fg-muted no-underline hover:bg-surface-300 hover:text-fg">
              <span className="w-5 text-center text-base">↪</span>
              Entrar
            </Link>
          )}
        </div>
      </aside>
    </>
  );
}

