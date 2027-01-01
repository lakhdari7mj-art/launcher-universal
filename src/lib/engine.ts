import type { Action } from "./actions";
import type { AiTrouble } from "./trouble";

/**
 * Le moteur de l'IA, le même pour le chat et pour les questions aux mails.
 * Le modèle lit la demande, choisit un outil, reçoit le vrai résultat, puis répond. Il ne fait rien sans outil.
 */

export type Call = { name: string; args: Record<string, unknown> };

/** Ce que le modèle lit quand son action attend la personne. */
export const ASKED = "La personne doit d’abord dire oui.";
/** Ce qu'un outil a trouvé ou fait. */
export type Result = {
  text: string;
  /** L'action qui a eu lieu, pour sa carte. */
  done?: Action;
  /** L'action attend un oui de la personne. */
  ask?: { action: Action; question: string };
};
export type Tool = {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, unknown>; required: string[] };
  /** `outside` : le résultat contient des mots écrits par d'autres, un mail par exemple. `act` : l'outil agit sur le PC. */
  kind: "read" | "outside" | "act";
  /** Montré pendant que l'outil travaille. */
  label: string;
  /** Agit dans la fenêtre d'une app. Ce qu'il y lit ne bloque pas la suite dans cette fenêtre, seulement les autres actions. */
  screen?: true;
  /** Le même appel deux fois de suite a un sens : un clic, par exemple. */
  repeats?: boolean;
  /** Une action dont la réponse est écrite par d'autres, comme un outil ajouté : la suite demande un oui, comme après un mail lu. */
  brings?: true;
  /** `wary` : des mots écrits par d'autres sont déjà dans la conversation, donc l'action demande un oui. */
  run: (args: Record<string, unknown>, wary: boolean) => Promise<Result>;
};

export type Wire = { role: "system" | "user" | "assistant" | "tool"; content: string; tool_name?: string; tool_calls?: { type: "function"; function: { index: number; name: string; arguments: Record<string, unknown> } }[] };
export type Reply = { status: "said"; calls: Call[] } | AiTrouble;
/** Envoie la conversation au modèle. `say` reçoit chaque bout de texte. */
export type Send = (messages: Wire[], tools: unknown[], say: (piece: string) => void) => Promise<Reply>;

export type Used = Call & { result: string; kind: Tool["kind"]; /** Voir `Tool`. */ brings?: true };
export type Turn = { role: "user"; text: string } | { role: "assistant"; text: string; used: Used[]; /** La réponse reprend des mots écrits par d'autres, sans outil pour le dire. */ outside?: boolean };
export type Progress = { text: string; actions: Action[]; used: Used[]; step: string | null };
/** `ask` : les actions qui attendent un oui. */
export type Outcome = Progress & { ask?: Action[]; trouble?: AiTrouble };

const MAX_STEPS = 6;
/** Remplir une fenêtre demande de la lire, de cliquer, de relire. */
const MAX_SCREEN_STEPS = 20;
const MAX_NUDGES = 2;
const LATER = "Pas encore fait : un seul geste à la fois. Choisis maintenant le geste qui vient juste après celui qui est fait, dans l'ordre de la demande.";
const MAX_HISTORY = 8000;
const MAX_RESULT = 10_000;
/** Le résultat d'un outil déjà utilisé : la réponse qui l'a suivi en dit l'essentiel. */
const MAX_OLD_RESULT = 300;

const cut = (text: string, length: number) => (text.length > length ? `${text.slice(0, length)}\n(suite coupée)` : text);

const calling = (calls: Call[], content = ""): Wire => ({
  role: "assistant",
  content,
  tool_calls: calls.map((c, index) => ({ type: "function", function: { index, name: c.name, arguments: c.args } })),
});

/** Les derniers échanges qui tiennent, avec les outils utilisés : « rouvre-le » n'a de sens qu'avec eux. */
export function remember(turns: Turn[]): Wire[] {
  let left = MAX_HISTORY;
  const kept: Wire[][] = [];
  for (const turn of [...turns].reverse()) {
    const wires: Wire[] = [];
    if (turn.role === "assistant" && turn.used.length) {
      wires.push(calling(turn.used));
      for (const u of turn.used) wires.push({ role: "tool", tool_name: u.name, content: cut(u.result, MAX_OLD_RESULT) });
    }
    if (turn.text) wires.push({ role: turn.role, content: turn.text });
    left -= wires.reduce((sum, w) => sum + w.content.length, 0);
    if (left < 0) break;
    kept.unshift(wires);
  }
  const all = kept.flat();
  // La conversation commence par la personne.
  const first = all.findIndex((w) => w.role === "user");
  return first < 0 ? [] : all.slice(first);
}

const tainted = (turn: Turn) => turn.role === "assistant" && (turn.outside === true || turn.used.some((u) => u.kind === "outside" || u.brings));

/**
 * La conversation sans un mot venu d'ailleurs : ce que la personne a écrit, et les actions faites.
 * Les réponses qui suivent un mail lu ont pu le reprendre : elles partent avec lui.
 */
export function cleaned(history: Turn[]): Turn[] {
  const from = history.findIndex(tainted);
  // D'une action, il ne reste que l'outil et ce qu'il visait. Un texte libre a pu être recopié d'un mail.
  const bare = (used: Used[]) => used.filter((u) => u.kind === "act" && /^Fait/.test(u.result)).map((u) => ({ ...u, args: u.brings ? {} : Object.fromEntries(Object.entries(u.args).filter(([key]) => key !== "texte")), result: "Fait." }));
  return from < 0 ? history : history.map((turn, i) => (i < from || turn.role === "user" ? turn : { ...turn, text: "", outside: false, used: bare(turn.used) }));
}

export const declare = (tools: Tool[]) => tools.map(({ name, description, parameters }) => ({ type: "function", function: { name, description, parameters } }));

const CLAIMS = /\b(?:j['’]ai (?:bien )?(?:ouvert|fermé|lancé|coupé|mis|réglé|baissé|monté|activé|désactivé|arrêté|éteint|noté|ajouté|programmé|quitté|remis|verrouillé|écrit|tapé|saisi|rempli|cliqué|inséré|effacé|remplacé)|c['’]est (?:fait|noté|enregistré|réglé)|je (?:m['’]en |me )souviendrai|je retiens |je (?:lance|ferme|coupe|ouvre) )/i;

/** La réponse reconnaît que ce n'est pas fait, ou pas sûr. */
const ADMITS = /\b(?:pas (?:pu|réussi|fait|sûr|apparu|marché|confirmé|vérifi|été)|mais|vérifie|n[’']apparaît|impossible|échou)/i;

const SUMS = /\d+(?:[ \u00a0\u202f.]\d{3})*(?:[.,]\d+)?(?=\s*(?:€|euros?\b))/gi;
/** Une somme que ni la personne ni un outil n'a donnée : le modèle l'a inventée, ou calculée de tête. */
const unfounded = (text: string, messages: Wire[]) => {
  const digits = (some: string) => some.replace(/[\s\u00a0\u202f]/g, "").replace(".", ",");
  const given = digits(messages.filter((m) => m.role !== "system").map((m) => m.content).join("|"));
  return (text.match(SUMS) ?? []).some((sum) => !given.includes(digits(sum)));
};

/** Après un geste dans une fenêtre, un nombre que rien n'a donné : le modèle annonce un résultat qu'il n'a pas lu. Les numéros des éléments ne comptent pas. */
const unread = (text: string, messages: Wire[]) => {
  const given = messages.filter((m) => m.role !== "system").map((m) => `${m.content.replace(/^\d+\. /gm, "")} ${(m.tool_calls ?? []).map((c) => JSON.stringify(c.function.arguments.texte ?? "")).join(" ")}`).join(" ");
  const known = new Set(given.match(/\d+(?:[.,]\d+)?/g) ?? []);
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).some((n) => !known.has(n));
};

export type Request = {
  rules: string;
  /** L'instant présent. Placé avec la dernière demande : le début ne bouge pas, et le modèle le relit d'un coup. */
  moment: string;
  history: Turn[];
  text: string;
  tools: Tool[];
  send: Send;
  /**
   * La dernière demande est un ordre clair. Le modèle choisit alors l'action sans rien voir de ce que d'autres ont écrit,
   * et elle peut se faire tout de suite. Sinon, après un mail lu, il ne peut que la proposer.
   */
  clear?: boolean;
  onProgress?: (progress: Progress) => void;
  stopped?: () => boolean;
};

export async function run({ rules, moment, history, text, tools, send, clear = false, onProgress = () => {}, stopped = () => false }: Request): Promise<Outcome> {
  const messages: Wire[] = [{ role: "system", content: rules }, ...remember(clear ? cleaned(history) : history), { role: "user", content: `(${moment})\n\n${text}` }];
  const declared = declare(tools);
  const now: Progress = { text: "", actions: [], used: [], step: null };
  const show = () => onProgress({ ...now, actions: [...now.actions], used: [...now.used] });
  let wary = !clear && history.some(tainted);
  /** Le texte d'une fenêtre a été lu : comme un mail, sauf pour agir dans cette même fenêtre. */
  let looked = false;
  let steps = MAX_STEPS;
  let nudges = 0;
  /** Le dernier geste dans une fenêtre qui n'a pas marché, ou que rien ne prouve. */
  let unproven: string | null = null;
  const readings: Wire[] = [];
  /** Les réponses refusées : elles ne prouvent rien. */
  const doubted = new Set<Wire>();

  for (let step = 0; step < steps; step++) {
    now.text = "";
    // Au dernier tour, plus d'outil : il faut répondre avec ce qui a été trouvé.
    const reply = await send(messages, step === steps - 1 ? [] : declared, (piece) => {
      now.text += piece;
      now.step = null;
      show();
    });
    if (stopped()) return now;
    if (reply.status !== "said") return { ...now, trouble: reply };
    if (reply.calls.length === 0) {
      now.text = now.text.trim();
      const acted = !unproven && (now.actions.length > 0 || now.used.some((u) => u.kind === "act"));
      // Dire qu'une chose est faite sans l'avoir faite, ou inventer une somme, sont les pires réponses.
      const claims = !acted && CLAIMS.test(now.text) && !(unproven && ADMITS.test(now.text));
      const guessed = !now.used.length && unfounded(now.text, messages.filter((m) => !doubted.has(m)));
      const unseen = looked && now.actions.some((a) => a.type === "screen") && unread(now.text, messages.filter((m) => !doubted.has(m)));
      const wrong = claims && unproven
        ? `la dernière action n'est pas confirmée. L'outil a répondu : « ${unproven} » Essaie autrement, ou dis-le franchement`
        : claims
        ? "aucun outil n'a été appelé, donc rien n'a été fait. Appelle l'outil qui convient, ou dis simplement que tu ne peux pas"
        : unseen
          ? "ce nombre n'a été lu nulle part. Dis ce que tu as fait, et dis que tu n'as pas pu lire le résultat"
        : guessed
          ? "cette somme ne vient d'aucun outil. Appelle l'outil qui la connaît, puis réponds"
          : !now.text && !now.actions.length
            ? "ta réponse était vide. Réponds à la demande, avec un outil si elle demande une action"
            : null;
      if (!wrong) return { ...now, step: null };
      // Le modèle insiste : la personne doit le savoir. Une somme peut être un simple calcul, donc elle reste.
      if (nudges === MAX_NUDGES) return { ...now, text: claims && unproven ? unproven : claims ? "Je n’ai rien fait : je n’ai pas compris quelle action lancer. Dis-le-moi autrement." : unseen ? "J’ai fait les gestes dans la fenêtre, mais je n’ai pas pu lire le résultat. Regarde-le directement." : guessed ? `${now.text}\n\nCette somme est calculée par l’IA, sans vérification.` : now.text, step: null };
      nudges++;
      if (now.text) {
        const refused: Wire = { role: "assistant", content: now.text };
        doubted.add(refused);
        messages.push(refused);
      }
      messages.push({ role: "user", content: `(Rappel de l'app : ${wrong}.)` });
      continue;
    }
    messages.push(calling(reply.calls, now.text));
    // Les outils d'une même étape ont été choisis avant de lire leurs résultats.
    const [mail, window] = [wary, looked];
    const asked: NonNullable<Result["ask"]>[] = [];
    const told: string[] = [];
    let moved = false;
    for (const call of reply.calls) {
      const tool = tools.find((t) => t.name === call.name);
      now.text = "";
      now.step = tool?.label ?? null;
      show();
      const before = mail || (window && !tool?.screen);
      if (tool?.screen) steps = MAX_SCREEN_STEPS;
      let result: Result;
      if (!tool) result = { text: `L'outil « ${call.name} » n'existe pas.` };
      else if (!tool.repeats && now.used.some((u) => /^(?:Fait|Déjà)/.test(u.result) && u.kind === "act" && u.name === call.name && JSON.stringify(u.args) === JSON.stringify(call.args))) result = { text: "Déjà fait à l'instant." };
      // Chaque geste change la fenêtre, et le modèle en demande plusieurs d'avance dans le désordre : il choisit le suivant après avoir vu l'effet du premier.
      else if (tool.screen && tool.kind === "act" && moved) result = { text: LATER };
      // Un texte tapé mais pas relu est peut-être bien là : le retaper l'écrirait deux fois.
      else if (!tool.repeats && now.used.some((u) => /^Pas vérifié/.test(u.result) && u.name === call.name && u.args.texte === call.args.texte)) result = { text: "Pas vérifié. Déjà tapé à l’instant, sans confirmation : je ne le retape pas." };
      else result = await tool.run(call.args, before).catch((e: unknown): Result => ({ text: `Échec : ${e instanceof Error ? e.message : e}` }));
      if (stopped()) return now;
      now.used.push({ ...call, result: result.text, kind: tool?.kind ?? "read", ...(tool?.brings && { brings: true as const }) });
      if (result.done) now.actions.push(result.done);
      if ((tool?.kind === "outside" && !tool.screen) || tool?.brings) wary = true;
      if (tool?.screen) looked = true;
      if (tool?.screen && tool.kind === "act") moved = true;
      if (tool?.screen && tool.kind === "act" && result.text !== LATER) unproven = /^Pas /.test(result.text) ? result.text.split("\n")[0].replace(/^Pas (?:fait|vérifié)\. /, "") : null;
      // Une seule proposition après un texte lu : un oui ne doit jamais en couvrir plusieurs.
      if (result.ask && (before || tool?.screen) && asked.length) result = { text: "Une seule proposition à la fois." };
      if (result.ask) asked.push(before ? { ...result.ask, question: `Cette proposition vient après un texte lu, pas directement de toi.\n\n${result.ask.question}` } : result.ask);
      else if (result.done) told.push((tool?.screen ? result.text.split("\n")[0] : result.text).replace(/^(?:Fait|Pas vérifié)\. /, ""));
      const wire: Wire = { role: "tool", tool_name: call.name, content: cut(result.text, MAX_RESULT) };
      messages.push(wire);
      // Une fenêtre relue remplace sa lecture d'avant : les garder toutes remplirait la mémoire du modèle.
      if (tool?.screen && wire.content.includes("\n")) {
        for (const old of readings) old.content = old.content.split("\n")[0];
        readings.push(wire);
      }
      show();
    }
    // Rien après une question : la suite dépend de la réponse.
    if (asked.length) return { ...now, text: [...told, ...asked.map((a) => a.question)].join("\n\n"), ask: asked.map((a) => a.action), step: null };
  }
  return { ...now, step: null };
}
