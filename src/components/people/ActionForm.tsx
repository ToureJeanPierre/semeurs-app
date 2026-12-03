"use client";

import { useActionState, useState, type ReactNode } from "react";
import type { FormState } from "@/app/actions/auth";
import { FormFeedback } from "@/components/admin/FormFeedback";
import { useBrand } from "@/components/BrandProvider";
import { Button } from "@/components/ui/Button";
import { SuccessCelebration, type Celebration } from "@/components/ui/SuccessCelebration";

type Counted = (NonNullable<FormState> & { round?: number }) | undefined;

/**
 * Formulaire générique : champs libres + bouton + message de résultat.
 * Après une réussite, les champs repartent de zéro (choix de personne compris),
 * pour enchaîner les saisies sans effacer à la main.
 * `celebrate` : dans l'application des fidèles, une réussite ouvre l'écran animé
 * (badge, ondes, plumes) au lieu d'un simple message.
 */
export function ActionForm({
  action,
  hidden = {},
  submitLabel,
  variant = "secondary",
  children,
  className = "flex flex-col gap-3",
  celebrate,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  hidden?: Record<string, string>;
  submitLabel: string;
  variant?: "primary" | "secondary" | "gold" | "ghost";
  children?: ReactNode;
  className?: string;
  celebrate?: Celebration;
}) {
  const [state, formAction, pending] = useActionState<Counted, FormData>(async (prev, formData) => {
    const result = await action(prev, formData);
    return result ? { ...result, round: (prev?.round ?? 0) + 1 } : result;
  }, undefined);
  const member = useBrand().kind === "member";
  const [closedRound, setClosedRound] = useState(0);
  const round = state?.success ? (state.round ?? 0) : 0;
  const celebrating = Boolean(celebrate && member && round && round !== closedRound);
  return (
    <form action={formAction} className={className} noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div key={state?.success ? state.round : "form"} className="contents">
        {children}
      </div>
      <FormFeedback state={state} />
      <Button type="submit" variant={variant} loading={pending}>
        {submitLabel}
      </Button>
      {celebrate && (
        <SuccessCelebration
          open={celebrating}
          celebration={celebrate}
          message={state?.success}
          onClose={() => setClosedRound(round)}
        />
      )}
    </form>
  );
}
