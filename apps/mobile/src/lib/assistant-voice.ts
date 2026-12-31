import {
  nearBase,
  parseLivePass,
  type LivePass,
  type SecretaryVoiceKey,
  speakLines,
  speechSeconds,
  talkHums,
  type TalkLine,
  type TalkMute,
} from "@menao/core";
import { createAudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { fetch } from "expo/fetch";
import { env } from "./env";
import { supabase } from "./supabase";

/**
 * La voix de l'assistante (F-494, ADR 0655) : celle choisie pour les appels, comme sur le site. Le
 * lecteur du téléphone joue des fichiers : la réponse se dit phrase par phrase, la suivante toujours
 * prête d'avance. Rien n'est gardé.
 */
/** Petits mots enregistrés d'avance avec chaque voix (F-495) : ils partent sans attendre le réseau. */
const HUMS: Record<SecretaryVoiceKey, readonly number[]> = {
  lucie: [
    require("../../assets/audio/lucie-1.m4a"),
    require("../../assets/audio/lucie-2.m4a"),
    require("../../assets/audio/lucie-3.m4a"),
    require("../../assets/audio/lucie-4.m4a"),
    require("../../assets/audio/lucie-5.m4a"),
    require("../../assets/audio/lucie-6.m4a"),
    require("../../assets/audio/lucie-7.m4a"),
    require("../../assets/audio/lucie-8.m4a"),
  ],
  claire: [
    require("../../assets/audio/claire-1.m4a"),
    require("../../assets/audio/claire-2.m4a"),
    require("../../assets/audio/claire-3.m4a"),
    require("../../assets/audio/claire-4.m4a"),
    require("../../assets/audio/claire-5.m4a"),
    require("../../assets/audio/claire-6.m4a"),
    require("../../assets/audio/claire-7.m4a"),
    require("../../assets/audio/claire-8.m4a"),
  ],
  marcel: [
    require("../../assets/audio/marcel-1.m4a"),
    require("../../assets/audio/marcel-2.m4a"),
    require("../../assets/audio/marcel-3.m4a"),
    require("../../assets/audio/marcel-4.m4a"),
    require("../../assets/audio/marcel-5.m4a"),
    require("../../assets/audio/marcel-6.m4a"),
    require("../../assets/audio/marcel-7.m4a"),
    require("../../assets/audio/marcel-8.m4a"),
  ],
  alexandre: [
    require("../../assets/audio/alexandre-1.m4a"),
    require("../../assets/audio/alexandre-2.m4a"),
    require("../../assets/audio/alexandre-3.m4a"),
    require("../../assets/audio/alexandre-4.m4a"),
    require("../../assets/audio/alexandre-5.m4a"),
    require("../../assets/audio/alexandre-6.m4a"),
    require("../../assets/audio/alexandre-7.m4a"),
    require("../../assets/audio/alexandre-8.m4a"),
  ],
};
const pickHum = talkHums();

const REFUSED: Record<string, TalkMute> = { non_inclus: "formule", minutes_epuisees: "minutes" };

async function request(body: Record<string, unknown>, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  return fetch(`${env.supabaseUrl}/functions/v1/${nearBase("assistant-speech")}`, {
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

/** De quoi écouter en direct (F-495) ; `null` : la phrase sera enregistrée puis transcrite. */
export async function livePass(): Promise<LivePass | null> {
  const response = await request({ ecoute: true });
  return response.ok ? parseLivePass(await response.json()) : null;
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
function play(sound: File | number, text: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const player = createAudioPlayer(sound instanceof File ? sound.uri : sound);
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

/** Dit les phrases à mesure qu'elles arrivent. Rend pourquoi elle n'a pas pu. */
export async function speak(
  lines: AsyncIterable<TalkLine>,
  signal: AbortSignal,
  voice: SecretaryVoiceKey,
): Promise<TalkMute | null> {
  const files: File[] = [];
  try {
    return await speakLines<File | number | null>(lines, signal, {
      async make(line) {
        if (typeof line !== "string") return HUMS[voice][pickHum(line)] ?? null;
        const file = await prepare(line, signal);
        if (file instanceof File) files.push(file);
        return file;
      },
      play: async (sound, text) => {
        if (sound !== null) await play(sound, text, signal);
      },
    });
  } finally {
    for (const file of files) drop(file);
  }
}
