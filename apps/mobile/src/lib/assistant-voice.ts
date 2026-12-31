import { speechSeconds, type TalkMute } from "@menao/core";
import { createAudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { fetch } from "expo/fetch";
import { env } from "./env";
import { supabase } from "./supabase";

/**
 * La voix de l'assistante (F-494, ADR 0655) : celle choisie pour les appels, comme sur le site. Le
 * lecteur du téléphone joue des fichiers : la réponse est dite en morceaux, le suivant toujours
 * prêt d'avance. Rien n'est gardé.
 */
/** Premier morceau court, pour répondre vite ; les suivants plus longs, d'une seule haleine. */
const FIRST_LENGTH = 45;
const NEXT_LENGTH = 280;

function parts(sentences: readonly string[]): string[] {
  const out: string[] = [];
  for (const sentence of sentences) {
    const last = out[out.length - 1];
    const max = out.length === 1 ? FIRST_LENGTH : NEXT_LENGTH;
    if (last !== undefined && last.length + sentence.length < max) {
      out[out.length - 1] = `${last} ${sentence}`;
    } else out.push(sentence);
  }
  return out;
}

const REFUSED: Record<string, TalkMute> = { non_inclus: "formule", minutes_epuisees: "minutes" };

async function request(body: Record<string, unknown>, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  return fetch(`${env.supabaseUrl}/functions/v1/assistant-speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${data.session?.access_token}`,
      apikey: env.supabaseKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });
}

async function muteOf(response: { json(): Promise<unknown> }): Promise<TalkMute> {
  const answer = (await response.json().catch(() => null)) as { status?: string } | null;
  return REFUSED[answer?.status ?? ""] ?? "muette";
}

let right: Promise<boolean> | null = null;

/**
 * La formule comprend-elle la voix ? Demandé dès l'ouverture de la discussion, puis retenu (un refus,
 * une minute : il vient peut-être de changer de formule). Un doute (réseau) laisse la voix s'ouvrir.
 */
export function voiceIncluded(): Promise<boolean> {
  right ??= (async () => {
    try {
      const response = await request({ etat: true });
      const included = response.ok || (await muteOf(response)) !== "formule";
      if (!included) setTimeout(() => (right = null), 60_000);
      return included;
    } catch {
      right = null;
      return true;
    }
  })();
  return right;
}

let count = 0;
async function prepare(text: string, signal: AbortSignal): Promise<File | TalkMute> {
  try {
    const response = await request({ texte: text, format: "mp3" }, signal);
    if (!response.ok) return await muteOf(response);
    const file = new File(Paths.cache, `voix-${Date.now()}-${++count}.mp3`);
    file.create({ overwrite: true });
    await file.write(new Uint8Array(await response.arrayBuffer()));
    return file;
  } catch {
    return "muette";
  }
}

const drop = (file: File) => {
  try {
    file.delete();
  } catch {
    // Déjà parti : le téléphone vide lui-même ce dossier.
  }
};

/** Joue un morceau ; un lecteur qui oublie de dire qu'il a fini ne bloque pas la conversation. */
function play(file: File, text: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const player = createAudioPlayer(file.uri);
    const done = () => {
      clearTimeout(limit);
      signal.removeEventListener("abort", done);
      ended.remove();
      player.pause();
      player.remove();
      resolve();
    };
    const limit = setTimeout(done, 4000 + speechSeconds(text) * 1800);
    const ended = player.addListener("playbackStatusUpdate", (status) => {
      if (status.didJustFinish) done();
    });
    signal.addEventListener("abort", done, { once: true });
    player.play();
  });
}

/** Dit les phrases ; s'arrête dès que `signal` le demande. Rend pourquoi elle n'a pas pu. */
export async function speak(
  sentences: readonly string[],
  signal: AbortSignal,
): Promise<TalkMute | null> {
  const texts = parts(sentences);
  const files: Promise<File | TalkMute>[] = [];
  const ready = (i: number) => {
    const text = texts[i];
    return text === undefined ? null : (files[i] ??= prepare(text, signal));
  };
  try {
    for (const [i, text] of texts.entries()) {
      const wanted = ready(i);
      void ready(i + 1);
      const file = await wanted;
      if (signal.aborted) return null;
      if (!(file instanceof File)) return file;
      await play(file, text, signal);
    }
    return null;
  } finally {
    for (const file of files) void file.then((f) => f instanceof File && drop(f));
  }
}
