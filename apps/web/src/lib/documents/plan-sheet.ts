import type { PlanSheetView } from "@menao/core";
import type { PlanSheetSource } from "@menao/documents/plan-pdf";
import type { PlanFileLink } from "@/components/pro/plan-viewer";

/** Ce que renvoie la route « plan-metre » : les vues, les plans et l'identité de l'entreprise. */
export type PlanSheetPayload = {
  name: string;
  client: string | null;
  company: string;
  logoUrl: string | null;
  files: PlanFileLink[];
  views: PlanSheetView[];
};

const read = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("plan illisible");
  return response.blob();
};
const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** Image remise droite et en JPEG, quel que soit son format : le PDF ignore l'orientation EXIF. */
async function asJpeg(url: string): Promise<PlanSheetSource> {
  const address = URL.createObjectURL(await read(url));
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image illisible");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0);
    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
    if (!jpeg) throw new Error("image illisible");
    return { kind: "jpeg", bytes: await bytes(jpeg) };
  } finally {
    URL.revokeObjectURL(address);
    // Safari garde la mémoire d'un canvas tant qu'il n'est pas vidé.
    canvas.width = canvas.height = 0;
  }
}

/** Plan métré d'un appel d'offres (F-386) ; null quand rien n'est placé sur les plans. */
export async function buildPlanSheet(tenderId: string): Promise<File | null> {
  const response = await fetch(`/pro/demandes/appels-offres/${tenderId}/plan-metre`);
  if (!response.ok) throw new Error("plan métré indisponible");
  const plan = (await response.json()) as PlanSheetPayload;
  if (plan.views.length === 0) return null;
  const { renderPlanPdf } = await import("@menao/documents/plan-pdf");
  // Un même PDF peut servir plusieurs pages : il n'est téléchargé qu'une fois.
  const originals = new Map<number, Promise<Uint8Array>>();
  const pdf = await renderPlanPdf(
    {
      name: plan.name,
      client: plan.client,
      company: plan.company,
      views: plan.views,
      files: plan.files.map((f) => f.name),
    },
    {
      logo: plan.logoUrl ? await logoOf(plan.logoUrl).catch(() => null) : null,
      source: async (index, page, image) => {
        const file = plan.files[index - 1];
        if (!file?.url) return null;
        if (file.kind !== "pdf") return asJpeg(file.url);
        if (image) {
          const url = file.pages?.find((p) => p.page === page)?.url;
          return url ? asJpeg(url) : null;
        }
        const original = originals.get(index) ?? read(file.url).then(bytes);
        originals.set(index, original);
        return { kind: "pdf", bytes: await original, page };
      },
    },
  );
  const name = plan.name
    .replace(/[\\/:*?"<>|]+/g, " ")
    .trim()
    .slice(0, 80);
  return new File([new Uint8Array(pdf)], `Plan métré - ${name}.pdf`, { type: "application/pdf" });
}

/** Logo de l'entreprise, dans son format d'origine (un PNG garde sa transparence). */
async function logoOf(url: string) {
  const blob = await read(url);
  const type = blob.type === "image/png" ? ("png" as const) : ("jpeg" as const);
  return { type, bytes: await bytes(blob) };
}
