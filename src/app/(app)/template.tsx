"use client";

import { motion } from "framer-motion";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useBrand } from "@/components/BrandProvider";

/**
 * Transition douce à chaque changement de page. Application des fidèles (style « Envol ») :
 * les blocs de la page arrivent en cascade (voir .envol-cascade dans globals.css).
 */
export default function Template({ children }: { children: ReactNode }) {
  // L'accueil garde ses propres animations (bannières, annonces) : pas de cascade par-dessus.
  const brand = useBrand();
  const pathname = usePathname();
  const cascade = brand.kind === "member" && pathname !== "/";
  return (
    <motion.div
      className={`flex flex-1 flex-col ${cascade ? "envol-cascade" : ""}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
