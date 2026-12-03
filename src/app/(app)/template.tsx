"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

/**
 * Transition douce à chaque changement de page : un seul fondu, sans déplacement
 * (une cascade de blocs donnait un mouvement saccadé, retour de Jean-Pierre du 03/12/2026).
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <motion.div
      className="flex flex-1 flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
