import { ModuleIcon } from "@/components/ui/icons";
import { roundColor } from "@/lib/module-colors";

const SIZES = {
  sm: { box: "size-9", icon: "size-[18px]" },
  hero: { box: "size-11", icon: "size-6" },
  md: { box: "size-[52px]", icon: "size-6" },
  lg: { box: "size-16", icon: "size-7" },
} as const;

/** Icône ronde colorée du style « Envol » : dégradé propre à chaque rubrique, ombre douce. */
export function RoundIcon({
  code,
  icon,
  size = "md",
  className = "",
}: {
  code: string;
  icon: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const c = roundColor(code);
  const s = SIZES[size];
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full ${s.box} ${c.ink === "dark" ? "text-[#3A2600]" : "text-white"} ${className}`}
      style={{
        backgroundImage: `linear-gradient(145deg, ${c.from}, ${c.to})`,
        boxShadow: `0 10px 20px -10px ${c.to}`,
      }}
    >
      <ModuleIcon name={icon} className={s.icon} strokeWidth={1.9} />
    </span>
  );
}
