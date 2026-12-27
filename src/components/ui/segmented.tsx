import { useId } from "react";

import { Glider } from "@/components/effects/glider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/** Un choix parmi quelques-uns, avec un fond qui glisse vers le choix actif. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: [T, React.ReactNode][];
}) {
  const id = useId();
  return (
    <ToggleGroup type="single" aria-label={label} value={value} onValueChange={(v) => v && onChange(v as T)}>
      {options.map(([option, text]) => (
        <ToggleGroupItem key={option} value={option}>
          {option === value && <Glider group={id} radius={10} className="bg-foreground" />}
          <span className="relative flex items-center gap-2">{text}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
