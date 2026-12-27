import { ToggleGroup } from "radix-ui";
import { useId, type ReactNode } from "react";

import { Glider } from "@/components/effects/glider";
import { cn } from "@/lib/utils";

/** Un choix parmi quelques grandes tuiles. */
export function Tiles<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: [T, ReactNode][];
  className?: string;
}) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 text-foreground/80">{label}</legend>
      <ToggleGroup.Root
        type="single"
        aria-label={label}
        value={value}
        onValueChange={(v) => v && onChange(v as T)}
        className={cn("grid gap-2.5", className)}
      >
        {options.map(([option, content]) => (
          <ToggleGroup.Item
            key={option}
            value={option}
            className="group/tile press relative min-w-0 cursor-pointer rounded-[14px] control outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {option === value && <Glider group={id} radius={14} className="control-on" />}
            <span className="relative flex size-full flex-col items-center justify-center gap-2 px-2">{content}</span>
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </fieldset>
  );
}
