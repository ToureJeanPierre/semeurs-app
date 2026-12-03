"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useBrand } from "@/components/BrandProvider";
import { ModuleIcon } from "@/components/ui/icons";
import { roundColor } from "@/lib/module-colors";
import { markTabNavigation } from "@/components/layout/NavTrail";
import type { NavLink } from "@/lib/navigation";

/** Barre du bas : icônes alignées, l'onglet actif en bleu roi (maquette du 26/10/2026). */
export function BottomNav({ items }: { items: NavLink[] }) {
  const pathname = usePathname();
  // Fidèles : chaque onglet garde la couleur de son icône ronde ; l'onglet actif est dans sa bulle.
  const round = useBrand().kind === "member";

  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgb(11_42_111/0.15)]"
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map(({ href, label, icon, code }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                // Onglets préchargés en entier : ils s'ouvrent sans attendre le serveur.
                prefetch
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  if (!active) markTabNavigation();
                }}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs transition-colors ${
                  active ? "font-bold text-royal" : "font-medium text-muted"
                }`}
              >
                {round ? (
                  <RoundTab active={active} code={code} icon={icon} />
                ) : (
                  <>
                    {active && (
                      <motion.span
                        layoutId="nav-indicator"
                        aria-hidden
                        className="absolute top-0 h-[3px] w-8 rounded-b-full bg-royal"
                        transition={{ type: "spring", stiffness: 500, damping: 38 }}
                      />
                    )}
                    <motion.span whileTap={{ scale: 0.82 }} animate={{ scale: active ? 1.08 : 1 }}>
                      <ModuleIcon name={icon} className="size-6" strokeWidth={active ? 2.3 : 1.8} />
                    </motion.span>
                  </>
                )}
                <span className={round ? "font-envol" : undefined}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Onglet du style « Envol » : icône colorée ; active, elle entre dans une bulle de sa couleur. */
function RoundTab({ active, code, icon }: { active: boolean; code: string; icon: string }) {
  const c = roundColor(code);
  return (
    <motion.span
      whileTap={{ scale: 0.82 }}
      animate={{ scale: active ? 1 : 0.92, y: active ? -2 : 0 }}
      transition={{ type: "spring", stiffness: 500, damping: 22 }}
      className="grid size-9 place-items-center rounded-full"
      style={
        active
          ? { backgroundImage: `linear-gradient(145deg, ${c.from}, ${c.to})`, boxShadow: `0 8px 16px -8px ${c.to}`, color: c.ink === "dark" ? "#3A2600" : "#fff" }
          : { color: c.ink === "dark" ? "#8A5A00" : c.to } // contraste ≥ 3:1 sur blanc
      }
    >
      <ModuleIcon name={icon} className="size-[22px]" strokeWidth={active ? 2.2 : 1.9} />
    </motion.span>
  );
}
