import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";

import logo from "@/everdock.svg";
import { cn } from "@/lib/utils";
import { version } from "../../package.json";

/** Remplace la barre de Windows : on y déplace la fenêtre, un double-clic l'agrandit. */
export function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    if (!isTauri()) return;
    const window = getCurrentWindow();
    const update = () => void window.isMaximized().then((full) => {
      setMaximized(full);
      // En plein écran, plus de coins ronds : on verrait le bureau derrière.
      document.documentElement.classList.toggle("maximized", full);
    });
    update();
    const unlisten = window.onResized(update);
    return () => void unlisten.then((stop) => stop());
  }, []);

  const act = (action: "minimize" | "toggleMaximize" | "close") => () => {
    if (isTauri()) void getCurrentWindow()[action]();
  };
  const buttons = [
    ["Réduire", Minus, act("minimize")],
    [maximized ? "Restaurer" : "Agrandir", maximized ? Copy : Square, act("toggleMaximize")],
    ["Fermer", X, act("close")],
  ] as const;

  return (
    // Au-dessus des boîtes de dialogue, pour que la fenêtre reste toujours manipulable.
    <header data-tauri-drag-region className="pointer-events-auto relative z-60 flex h-10 shrink-0 items-center justify-between pr-2">
      <p className="pointer-events-none flex items-center gap-2 pl-5 text-[13px] text-foreground/65">
        <img src={logo} alt="" className="size-4" />
        <span className="truncate">
          <span className="font-medium text-foreground/90">Everdock</span> {version}
          {!isTauri() && ", aperçu avec des données fictives"}
        </span>
      </p>
      <div className="flex h-full">
        {buttons.map(([label, Icon, onClick], i) => (
          <button
            key={i}
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className={cn(
              "grid h-full w-12 place-items-center text-foreground/80 transition-colors duration-150 outline-none hover:bg-white/12 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset [&_svg]:size-4",
              i === 1 && "[&_svg]:size-3.5",
              i === 2 && "hover:bg-[#c42b1c] hover:text-white",
            )}
          >
            <Icon strokeWidth={1.6} className={i === 1 && maximized ? "-scale-x-100" : undefined} />
          </button>
        ))}
      </div>
    </header>
  );
}
