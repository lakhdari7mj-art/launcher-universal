import { NotebookPen } from "lucide-react";
import { useState } from "react";

import { Tile } from "@/components/widgets/tile";
import { load, store } from "@/lib/storage";

export function NotesTile() {
  const [text, setText] = useState(() => load("notepad", ""));
  return (
    <Tile Icon={NotebookPen} title="Notes">
      <textarea
        aria-label="Notes"
        placeholder="Ce que tu ne veux pas oublier. C’est enregistré à mesure."
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          store("notepad", e.target.value);
        }}
        className="scroll-area min-h-0 flex-1 resize-none rounded-lg field px-3 py-2 text-sm leading-relaxed outline-none select-text placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
      />
    </Tile>
  );
}
