import { invoke, isTauri } from "@tauri-apps/api/core";
import { Activity, Bluetooth, Download, Lock, Monitor, Moon, Power, RotateCcw, Settings, Volume2, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";

const SETTINGS: [string, string, LucideIcon][] = [
  ["sound", "Son", Volume2],
  ["display", "Écran", Monitor],
  ["bluetooth", "Bluetooth", Bluetooth],
  ["update", "Mises à jour", Download],
  ["tasks", "Gestionnaire des tâches", Activity],
];

const CONFIRM = {
  restart: { title: "Redémarrer le PC ?", action: "Redémarrer" },
  off: { title: "Éteindre le PC ?", action: "Éteindre" },
};

export function PcActions() {
  const [asked, setAsked] = useState<keyof typeof CONFIRM | null>(null);
  // Le texte reste en place pendant que la boîte se ferme.
  const [last, setLast] = useState<keyof typeof CONFIRM>("off");
  const [error, setError] = useState<string | null>(null);
  const run = (command: string, args: Record<string, string>) => {
    setError(null);
    if (isTauri()) invoke(command, args).catch((e) => setError(String(e)));
  };
  const ask = (action: keyof typeof CONFIRM) => {
    setLast(action);
    setAsked(action);
  };
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Menu>
        <MenuTrigger asChild>
          <Button variant="secondary">
            <Settings /> Réglages Windows
          </Button>
        </MenuTrigger>
        <MenuContent>
          {SETTINGS.map(([name, label, Icon]) => (
            <MenuItem key={name} onSelect={() => run("open_setting", { name })}>
              <Icon aria-hidden /> {label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
      <Menu>
        <MenuTrigger asChild>
          <Button variant="secondary">
            <Power /> Alimentation
          </Button>
        </MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => run("power_action", { action: "lock" })}>
            <Lock aria-hidden /> Verrouiller
          </MenuItem>
          <MenuItem onSelect={() => run("power_action", { action: "sleep" })}>
            <Moon aria-hidden /> Mettre en veille
          </MenuItem>
          <MenuItem onSelect={() => ask("restart")}>
            <RotateCcw aria-hidden /> Redémarrer
          </MenuItem>
          <MenuItem onSelect={() => ask("off")}>
            <Power aria-hidden /> Éteindre
          </MenuItem>
        </MenuContent>
      </Menu>
      <Dialog open={asked !== null} onOpenChange={(open) => !open && setAsked(null)}>
        <DialogContent className="max-w-[min(26rem,calc(100%-2rem))]">
          <DialogTitle>{CONFIRM[last].title}</DialogTitle>
          <DialogDescription>Enregistre ton travail avant : toutes les apps vont se fermer.</DialogDescription>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setAsked(null)}>
              Annuler
            </Button>
            <Button
              onClick={() => {
                setAsked(null);
                run("power_action", { action: last });
              }}
            >
              {CONFIRM[last].action}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
