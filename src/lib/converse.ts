import { Channel, invoke } from "@tauri-apps/api/core";

import type { Reply, Send } from "./engine";

let before: Promise<unknown> = Promise.resolve();

/** Un tour de l'IA du PC. Un seul à la fois : une question aux mails attend que le chat ait fini son tour. */
export const converse: Send = (messages, tools, say) => {
  const turn = before.then(async (): Promise<Reply> => {
    const pieces = new Channel<string>();
    pieces.onmessage = say;
    try {
      return await invoke<Reply>("converse", { messages, tools, pieces });
    } catch (e) {
      return { status: "failed", reason: String(e) };
    }
  });
  before = turn;
  return turn;
};
