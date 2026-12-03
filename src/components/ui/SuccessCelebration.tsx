"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { roundColor } from "@/lib/module-colors";

export type Celebration = {
  /** Code de la rubrique : donne la couleur du badge (voir module-colors). */
  code: string;
  title: string;
  verse?: string;
  verseRef?: string;
};

const FEATHERS = [
  { left: "18%", dx: -30, r: -40, delay: 0.5, color: "#3BA7F0" },
  { left: "34%", dx: 18, r: 30, delay: 0.9, color: "#FFC93C" },
  { left: "52%", dx: -12, r: 60, delay: 0.7, color: "#1546B8" },
  { left: "68%", dx: 26, r: -20, delay: 1.1, color: "#F08A1C" },
  { left: "82%", dx: -20, r: 45, delay: 0.6, color: "#8E7CFF" },
];

/**
 * Écran de réussite animé (maquette « Don envoyé » adoptée par Jean-Pierre le 03/12/2026) :
 * badge qui tourne, ondes, plumes qui s'envolent, puis le message et un verset.
 * Peu de texte ; se ferme d'un geste. Sobre si le téléphone demande moins d'animations.
 */
export function SuccessCelebration({
  open,
  celebration,
  message,
  onClose,
}: {
  open: boolean;
  celebration: Celebration;
  message?: string;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const c = roundColor(celebration.code);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="celebration-title"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[linear-gradient(180deg,#DDF0FF_0%,#F2F8FF_55%,#FFFFFF_100%)] px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
        >
          {!reduce &&
            FEATHERS.map((f) => (
              <motion.span
                key={f.left}
                aria-hidden
                className="absolute bottom-[38%] h-[22px] w-[10px] rounded-[50%_50%_50%_50%/80%_80%_20%_20%]"
                style={{ left: f.left, backgroundColor: f.color }}
                initial={{ opacity: 0, y: 0, x: 0, rotate: 0 }}
                animate={{ opacity: [0, 1, 0], y: -280, x: f.dx, rotate: f.r }}
                transition={{ duration: 3.6, delay: f.delay, repeat: Infinity, ease: "easeOut" }}
              />
            ))}

          <div className="relative grid size-56 place-items-center">
            {!reduce &&
              [0, 0.9, 1.8].map((d) => (
                <motion.span
                  key={d}
                  aria-hidden
                  className="absolute size-28 rounded-full border-[3px]"
                  style={{ borderColor: c.from }}
                  initial={{ scale: 0.6, opacity: 0.9 }}
                  animate={{ scale: 2.2, opacity: 0 }}
                  transition={{ duration: 2.8, delay: d, repeat: Infinity, ease: "easeOut" }}
                />
              ))}
            <motion.span
              className="grid size-32 place-items-center rounded-full"
              style={{ backgroundImage: `linear-gradient(145deg, ${c.from}, ${c.to})`, boxShadow: `0 24px 50px -16px ${c.to}` }}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 12, delay: 0.15 }}
            >
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" aria-hidden>
                <motion.path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  stroke={c.ink === "dark" ? "#3A2600" : "#FFFFFF"}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.5, delay: 0.7, ease: "easeOut" }}
                />
              </svg>
            </motion.span>
          </div>

          <motion.div
            className="relative flex max-w-sm flex-col items-center gap-2 text-center"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <h2 id="celebration-title" className="font-envol text-3xl font-extrabold leading-tight text-night">
              {celebration.title}
            </h2>
            {message && <p className="text-base font-semibold text-royal">{message}</p>}
          </motion.div>

          {celebration.verse && (
            <motion.p
              className="relative mt-6 max-w-sm rounded-[1.375rem] bg-white px-5 py-4 text-center text-sm leading-relaxed text-muted shadow-[0_16px_36px_-18px_rgb(21_70_184/0.45)]"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.2, duration: 0.6 }}
            >
              « {celebration.verse} »
              {celebration.verseRef && <strong className="mt-1 block font-envol text-royal">{celebration.verseRef}</strong>}
            </motion.p>
          )}

          <motion.button
            type="button"
            onClick={onClose}
            autoFocus
            className="relative mt-8 h-14 w-full max-w-sm rounded-full bg-royal font-envol text-lg font-bold text-white shadow-[0_14px_30px_-12px_rgb(21_70_184/0.8)] active:scale-95"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.5, duration: 0.5 }}
          >
            Continuer
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
