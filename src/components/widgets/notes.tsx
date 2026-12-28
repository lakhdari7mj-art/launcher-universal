import { NotebookPen } from "lucide-react";
import { useState } from "react";

import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { load, store } from "@/lib/storage";

export function NotesWidget() {
  const [text, setText] = useState(() => load("notepad", ""));
  return (
    <Card>
      <CardTitle className="min-h-11">
        <TitleIcon icon={NotebookPen} />
        Notes
      </CardTitle>
      <textarea
        aria-label="Notes"
        placeholder="Écris ici ce que tu ne veux pas oublier. C’est enregistré à mesure, sur ton PC."
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          store("notepad", e.target.value);
        }}
        className="scroll-area min-h-50 flex-1 resize-none rounded-lg field p-4 leading-relaxed outline-none select-text placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
      />
    </Card>
  );
}
