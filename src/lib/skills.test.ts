import { expect, test } from "vitest";

import { confirmation, fromToolCall, understand } from "./actions";
import { clearClipboardHistory, getClipboardHistory, recordClipboard } from "./clipboard-history";
import { isSkillEnabled, setSkillEnabled, skillPackFor } from "./skills";

const known = { games: [], shortcuts: [] };

test("reconnaît les nouveaux skills Windows (fenêtres, bureau, capture, presse-papiers, fichiers, luminosité, énergie, kill)", () => {
  expect(understand("Quelles fenêtres sont ouvertes ?", known)).toEqual([{ type: "windowsList" }]);
  expect(understand("Passe sur Spotify", known)).toEqual([{ type: "windowAction", target: "spotify", action: "focus" }]);
  expect(understand("Réduis Discord", known)).toEqual([{ type: "windowAction", target: "discord", action: "minimize" }]);
  expect(understand("Affiche le bureau", known)).toEqual([{ type: "desktop" }]);
  expect(understand("Prends une capture d’écran", known)).toEqual([{ type: "screenshot" }]);
  expect(understand("Lis le presse-papiers", known)).toEqual([{ type: "clipboardRead" }]);
  expect(understand("Vide le presse-papiers", known)).toEqual([{ type: "clipboardClear" }]);
  expect(understand("Cherche le fichier facture", known)).toEqual([{ type: "findFiles", query: "facture" }]);
  expect(understand("Mets la luminosité à 75 %", known)).toEqual([{ type: "brightness", to: 75 }]);
  expect(understand("Baisse la luminosité", known)).toEqual([{ type: "brightnessDelta", by: -15 }]);
  expect(understand("Passe en mode performance", known)).toEqual([{ type: "powerPlan", mode: "high" }]);
  expect(understand("Ferme Discord", known)).toEqual([{ type: "killApp", name: "discord" }]);
});

test("reconnaît les notes et les ordres composés sans confondre avec une question de note/avis", () => {
  expect(understand("Note-moi acheter du café", known)).toEqual([{ type: "note", text: "acheter du café" }]);
  expect(understand("Prends une note : appeler le dentiste", known)).toEqual([{ type: "note", text: "appeler le dentiste" }]);
  expect(understand("Coupe le son et note : acheter du café", known)).toEqual([
    { type: "switch", name: "sound", on: false },
    { type: "note", text: "acheter du café" },
  ]);
  expect(understand("note moyenne de Nuit Polaire ?", known)).toBeNull();
});

test("demande toujours confirmation pour fermer une application et associe chaque action à son pack", () => {
  expect(confirmation({ type: "killApp", name: "Discord" })).not.toBeNull();
  expect(skillPackFor({ type: "windowsList" })).toBe("windows");
  expect(skillPackFor({ type: "findFiles", query: "cv" })).toBe("files");
  expect(skillPackFor({ type: "brightness", to: 60 })).toBe("system");

  setSkillEnabled("windows", false);
  expect(isSkillEnabled("windows")).toBe(false);
  setSkillEnabled("windows", true);
  expect(isSkillEnabled("windows")).toBe(true);
});

test("reconnaît snap fenêtres, sorties audio, historique presse-papiers, modes/routines et tool-calling Ollama", () => {
  expect(understand("Mets VS Code à gauche", known)).toEqual([{ type: "windowSnap", target: "vs code", side: "left" }]);
  expect(understand("Colle Chrome à droite", known)).toEqual([{ type: "windowSnap", target: "chrome", side: "right" }]);
  expect(understand("Passe sur le casque", known)).toEqual([{ type: "audioOutput", target: "casque" }]);
  expect(understand("Sorties audio", known)).toEqual([{ type: "audioOutput" }]);
  expect(understand("Historique du presse-papiers", known)).toEqual([{ type: "clipboardHistory" }]);
  expect(understand("Lance le mode Focus", known)).toEqual([{ type: "routine", id: "focus" }]);
  expect(understand("Passe en mode Gaming", known)).toEqual([{ type: "routine", id: "gaming" }]);
  expect(understand("Active le mode Soir", known)).toEqual([{ type: "routine", id: "evening" }]);

  expect(fromToolCall("set_volume", { percent: 45 })).toEqual({ type: "volume", to: 45 });
  expect(fromToolCall("run_routine", { id: "focus" })).toEqual({ type: "routine", id: "focus" });
  expect(fromToolCall("unknown_tool", {})).toBeNull();

  clearClipboardHistory();
  recordClipboard("Premier extrait");
  recordClipboard("Deuxième extrait");
  recordClipboard("Premier extrait");
  expect(getClipboardHistory().map((e) => e.text)).toEqual(["Premier extrait", "Deuxième extrait"]);
});
