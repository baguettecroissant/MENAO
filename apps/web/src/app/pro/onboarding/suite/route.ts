import { isGuideStepKey } from "@menao/core";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getOnboardingContext } from "@/lib/artisan/context";
import { nextStepPath } from "@/lib/artisan/guide";

/**
 * « Étape suivante » du parcours guidé (ADR 0373) : la première étape qui reste à faire après
 * `?apres=` ; sans paramètre, la première tout court. À la fin, ou une fois le dossier envoyé,
 * « Mon dossier ».
 */
export async function GET(request: NextRequest) {
  const after = request.nextUrl.searchParams.get("apres");
  redirect(nextStepPath(await getOnboardingContext(), isGuideStepKey(after) ? after : null));
}
