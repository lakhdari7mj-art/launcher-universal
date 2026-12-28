import { invoke, isTauri } from "@tauri-apps/api/core";
import { Brush, FileArchive, FolderSearch, Trash2 } from "lucide-react";
import { useState } from "react";

import { StoreIcon } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLastPlayed, formatSize } from "@/lib/format";
import { forgotten, type Game } from "@/lib/library";
import { sampleCleanup } from "@/lib/samples";

export type BigFile = { path: string; name: string; folder: string; bytes: number; modified: number };
export type Cleanup = { files: BigFile[]; bin: number | null; temporary: number };

/** Ce qui prend de la place, cherché à l'ouverture seulement. Rien ne part sans un oui. */
export function CleanupButton({ games }: { games: Game[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Brush /> Ménage
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-5rem)] max-w-[min(46rem,calc(100%-2rem))] grid-rows-[auto_auto_minmax(0,1fr)]">
          <DialogTitle>Ménage</DialogTitle>
          <DialogDescription>Ce qui prend de la place sur ton PC. Rien n’est supprimé sans ton accord.</DialogDescription>
          <Content games={games} />
        </DialogContent>
      </Dialog>
    </>
  );
}

const Section = ({ title, detail, children }: { title: string; detail: string; children: React.ReactNode }) => (
  <section>
    <h3 className="text-lg">{title}</h3>
    <p className="mb-3 text-sm text-muted-foreground">{detail}</p>
    {children}
  </section>
);
const ROW = "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-white/5 py-2.5 pr-2.5 pl-4";
const Name = ({ name, detail, title }: { name: string; detail: string; title?: string }) => (
  <span className="min-w-0 flex-1 basis-48" title={title}>
    <span className="block truncate font-medium">{name}</span>
    <span className="block truncate text-sm text-muted-foreground">{detail}</span>
  </span>
);
const Size = ({ bytes }: { bytes: number }) => <span className="tabular-nums">{formatSize(bytes)}</span>;

function Content({ games }: { games: Game[] }) {
  const [state, setState] = useState<Cleanup | string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Le fichier dont on attend le oui. */
  const [asked, setAsked] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  if (!started) {
    setStarted(true);
    void (isTauri() ? invoke<Cleanup>("get_cleanup") : new Promise<Cleanup>((done) => setTimeout(() => done(sampleCleanup), 600))).then(setState, (e) => setState(String(e)));
  }
  const attempt = async <T,>(command: string, args: Record<string, unknown>, sample: T): Promise<T | null> => {
    setError(null);
    try {
      return isTauri() ? await invoke<T>(command, args) : sample;
    } catch (e) {
      setError(String(e));
      return null;
    }
  };
  const edit = (change: (old: Cleanup) => Cleanup) => setState((old) => (old && typeof old === "object" ? change(old) : old));
  const recycle = async (file: BigFile) => {
    setAsked(null);
    const gone = await attempt("recycle_file", { path: file.path }, true);
    if (gone) edit((old) => ({ ...old, files: old.files.filter((f) => f.path !== file.path), bin: (old.bin ?? 0) + file.bytes }));
  };

  if (typeof state === "string")
    return (
      <p role="alert" className="py-4">
        {state}
      </p>
    );
  const old = forgotten(games);
  return (
    <div className="-mr-2 scroll-area flex min-h-0 flex-col gap-7 pr-2">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Section title="Jeux que tu ne lances plus" detail="Pas ouverts depuis deux mois, ou sans partie connue. Les plus gros d’abord. Steam ou Windows te demandera confirmation.">
        {old.length === 0 ? (
          <p>Tu as joué à tous tes jeux récemment.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {old.slice(0, 10).map((g) => (
              <li key={g.id} className={ROW}>
                <StoreIcon store={g.store} className="text-muted-foreground" />
                <Name name={g.name} detail={g.lastPlayed ? formatLastPlayed(g.lastPlayed) : "Aucune partie connue"} />
                {g.sizeBytes !== null && <Size bytes={g.sizeBytes} />}
                <Button variant="secondary" aria-label={`Désinstaller ${g.name}`} onClick={() => void attempt("uninstall_game", { id: g.id }, null)}>
                  Désinstaller
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Gros fichiers" detail="Plus de 300 Mo, dans Téléchargements, Bureau, Documents et Vidéos.">
        {!state ? (
          <Skeleton className="h-32" />
        ) : state.files.length === 0 ? (
          <p>Aucun gros fichier trouvé.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {state.files.map((f) => (
              <li key={f.path} className={ROW}>
                <FileArchive aria-hidden strokeWidth={1.6} className="size-5 shrink-0 text-muted-foreground" />
                <Name name={f.name} title={f.path} detail={`${f.folder}, modifié le ${new Date(f.modified * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`} />
                <Size bytes={f.bytes} />
                {asked === f.path ? (
                  <span className="flex gap-2">
                    <Button autoFocus onClick={() => void recycle(f)}>
                      Mettre à la corbeille
                    </Button>
                    <Button variant="ghost" onClick={() => setAsked(null)}>
                      Annuler
                    </Button>
                  </span>
                ) : (
                  <span className="flex gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Montrer ${f.name} dans son dossier`} title="Montrer dans son dossier" onClick={() => void attempt("show_file", { path: f.path }, null)}>
                      <FolderSearch />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Mettre ${f.name} à la corbeille`} title="Mettre à la corbeille" onClick={() => setAsked(f.path)}>
                      <Trash2 />
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {state && (
        <Section title="Place à récupérer" detail="La place d’un fichier supprimé ne revient qu’une fois la corbeille vidée.">
          <ul className="flex flex-col gap-2">
            {state.bin !== null && (
              <li className={ROW}>
                <Name name="Corbeille" detail={state.bin ? "Windows te demandera confirmation" : "Elle est vide"} />
                {state.bin > 0 && (
                  <>
                    <Size bytes={state.bin} />
                    <Button variant="secondary" onClick={() => void attempt("empty_bin", {}, 0).then((bin) => bin !== null && edit((old) => ({ ...old, bin })))}>
                      Vider
                    </Button>
                  </>
                )}
              </li>
            )}
            <li className={ROW}>
              <Name name="Fichiers temporaires" detail="Plus utilisés depuis une semaine. Windows fait le tri" />
              <Size bytes={state.temporary} />
              <Button variant="secondary" onClick={() => void attempt("open_setting", { name: "storage" }, null)}>
                Ouvrir le nettoyage
              </Button>
            </li>
          </ul>
        </Section>
      )}
    </div>
  );
}
