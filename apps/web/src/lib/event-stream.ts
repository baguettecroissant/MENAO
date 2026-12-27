/** Événement reçu au fil de l'eau d'une Edge Function (`data: {"type": …}`). */
export type StreamEvent = { type: string } & Record<string, unknown>;

/** Lit une réponse au fil de l'eau : `onEvent` rend `true` pour arrêter la lecture. */
export async function readEvents(
  response: Response,
  onEvent: (event: StreamEvent) => boolean | void,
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
      if (event.startsWith("data: ") && onEvent(JSON.parse(event.slice(6)) as StreamEvent)) return;
    }
    if (done) return;
  }
}
