/** Événement reçu au fil de l'eau d'une Edge Function (`data: {"type": …}`). */
export type StreamEvent = { type: string } & Record<string, unknown>;

/** Ce qu'il faut d'une réponse pour la lire morceau par morceau (site et application). */
export type StreamedResponse = {
  body: {
    getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array | undefined }> };
  } | null;
};

/** Lit une réponse au fil de l'eau : `onEvent` rend `true` pour arrêter la lecture. */
export async function readEvents(
  response: StreamedResponse,
  onEvent: (event: StreamEvent) => unknown,
): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    text += decoder.decode(value, { stream: !done });
    const events = text.split("\n\n");
    text = done ? "" : (events.pop() ?? "");
    for (const event of events) {
      if (!event.startsWith("data: ")) continue;
      if (onEvent(JSON.parse(event.slice(6)) as StreamEvent) === true) return;
    }
    if (done) return;
  }
}
