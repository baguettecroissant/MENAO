"use client";

import { DraftingCompass, Image as ImageIcon, Loader2, Map as MapIcon } from "lucide-react";
import { useId, useState } from "react";
import { DropZone, FileItem, sizeLabel } from "@/components/pro/file-drop";
import { fr } from "@/i18n/fr";
import { type DrawingResult, openPlanDrawing, planKind } from "@/lib/upload/plan-upload";

const t = fr.pro.tenders;

/** Lecture d'un dessin lancée au dépôt ; `result` une fois finie. */
type DrawingState = { reading: Promise<DrawingResult>; result?: DrawingResult };

/**
 * Plans choisis avant l'envoi : `max` au plus. Un dessin AutoCAD est lu dès son dépôt, l'artisan
 * voit tout de suite ce qu'il contient.
 */
export function usePlanPicker(max: number) {
  const [files, setFiles] = useState<File[]>([]);
  const [drawings, setDrawings] = useState<ReadonlyMap<File, DrawingState>>(new Map());
  const [error, setError] = useState<string | null>(null);

  async function openDrawing(file: File) {
    const reading = openPlanDrawing(file);
    setDrawings((map) => new Map(map).set(file, { reading }));
    const result = await reading;
    setDrawings((map) => new Map(map).set(file, { reading, result }));
  }

  function add(added: File[]) {
    setError(null);
    const valid = added.filter((f) => planKind(f));
    if (valid.length < added.length) setError(t.plan.errors.files);
    setFiles((current) => [...current, ...valid].slice(0, max));
    if (files.length + valid.length > max) setError(t.plan.errors.tooMany);
    for (const file of valid.slice(0, max - files.length)) {
      if (planKind(file) === "drawing") void openDrawing(file);
    }
  }

  return {
    files,
    add,
    remove: (index: number) => setFiles((list) => list.filter((_, i) => i !== index)),
    clear: () => setFiles([]),
    drawing: (file: File) => drawings.get(file),
    error,
    setError,
  };
}

/** Plans choisis, ce que chacun contient, et la zone de dépôt. */
export function PlanPicker({ picker }: { picker: ReturnType<typeof usePlanPicker> }) {
  const id = useId();
  const { files } = picker;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{t.plan.files}</span>
      {files.length > 0 && (
        <ul className="flex flex-col gap-2">
          {files.map((file, i) => {
            const kind = planKind(file);
            const drawing = picker.drawing(file)?.result;
            const reading = kind === "drawing" && !drawing;
            const failed = drawing !== undefined && "error" in drawing;
            const info = reading
              ? t.drop.drawing.reading
              : drawing
                ? "error" in drawing
                  ? drawing.error
                  : drawing.info
                : kind === "pdf"
                  ? `${t.drop.pdfPlan} · ${sizeLabel(file.size)}`
                  : t.drop.photo;
            return (
              <FileItem
                key={`${file.name}-${i}`}
                icon={
                  reading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : kind === "drawing" ? (
                    <DraftingCompass className="size-4" />
                  ) : kind === "pdf" ? (
                    <MapIcon className="size-4" />
                  ) : (
                    <ImageIcon className="size-4" />
                  )
                }
                name={file.name}
                info={info}
                warn={failed || kind === "jpg"}
                onRemove={() => picker.remove(i)}
                removeLabel={t.drop.remove(file.name)}
              />
            );
          })}
        </ul>
      )}
      <DropZone
        id={`${id}-plans`}
        label={t.plan.files}
        multiple
        accept=".pdf,.dwg,.dxf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        title={files.length ? t.drop.addPlan : t.drop.choosePlans}
        hint={t.drop.plansHint}
        onFiles={picker.add}
      />
    </div>
  );
}
