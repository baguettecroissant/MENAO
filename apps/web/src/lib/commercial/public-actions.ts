"use server";

import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/server";

/** Pages ouvertes par un lien, sans compte : la présentation et le mot du livre d'or (F-514). */
const TOKEN = /^[a-f0-9]{24}$/;

/** La présentation s'est affichée. Le conseiller qui relit la sienne n'est pas compté (en base). */
export async function openBooklet(token: string): Promise<void> {
  if (!TOKEN.test(token)) return;
  const supabase = await createClient();
  await supabase.rpc("commercial_booklet_opened", { p_token: token });
}

export async function writeWord(
  token: string,
  body: string,
  consent: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const t = fr.advisor.guestbook.public;
  const text = String(body ?? "").trim();
  if (text.length < 2) return { ok: false, error: t.short };
  if (consent !== true) return { ok: false, error: t.consentMissing };
  if (!TOKEN.test(token)) return { ok: false, error: t.goneTitle };
  const supabase = await createClient();
  const { error } = await supabase.rpc("commercial_write_word", {
    p_token: token,
    p_body: text.slice(0, 400),
    p_consent: true,
  });
  if (!error) return { ok: true };
  return { ok: false, error: error.code === "P0002" ? t.goneTitle : fr.advisor.errors.unavailable };
}
