import { Tick } from "@/components/effects/settle";
import { cn } from "@/lib/utils";

/** Le rond à cocher des tâches et des mails. `settling` : la coche se trace. */
export function CheckButton({ checked = false, settling, label, title, onClick, className }: { checked?: boolean; settling: boolean; label: string; title?: string; onClick: () => void; className?: string }) {
  const on = checked || settling;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      title={title ?? "Cocher, dans l’app seulement"}
      onClick={onClick}
      className={cn("group/check relative z-10 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring", className)}
    >
      <span
        className={cn(
          "grid size-6 place-items-center rounded-full border-[1.5px] border-white/35 group-hover/check:border-ring",
          on && "border-transparent bg-primary text-primary-foreground",
          settling && "tick-pop bg-[#5ce0b8] text-[#06231a]",
        )}
      >
        <Tick key={String(settling)} drawn={settling} className={cn("size-4 opacity-0 group-hover/check:opacity-60", on && "opacity-100 group-hover/check:opacity-100")} />
      </span>
    </button>
  );
}
