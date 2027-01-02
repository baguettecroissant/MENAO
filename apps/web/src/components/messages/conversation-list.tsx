import type { Database } from "@menao/db";
import Link from "next/link";
import { TradePill } from "@/components/client/space/parts";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { fr } from "@/i18n/fr";
import { formatListDate } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.messages;
type ConversationRow = Database["public"]["Functions"]["my_conversations"]["Returns"][number];

/** Liste « Messages » (F-40) : interlocuteur, chantier, dernier message, heure, non lus. */
export function ConversationList({
  rows,
  basePath,
  avatarUrls,
  now,
  activeId,
  framed = true,
  tradeCodes,
}: {
  rows: readonly ConversationRow[];
  basePath: "/mon-espace/messages" | "/pro/messages" | "/pro/decouvrir/messages";
  avatarUrls: ReadonlyMap<string, string>;
  now: Date;
  /** Conversation ouverte à côté (vue en deux colonnes de l'espace pro, ADR 0249). */
  activeId?: string;
  /** Cadre de carte autour de la liste ; sans cadre dans la colonne de gauche. */
  framed?: boolean;
  /** Métier de chaque conversation (espace du particulier, F-237) : pastille de couleur. */
  tradeCodes?: Readonly<Record<string, string>>;
}) {
  return (
    <ul
      className={`flex flex-col divide-y divide-border overflow-hidden bg-surface ${
        framed ? "rounded-card border border-border shadow-card" : ""
      }`}
    >
      {rows.map((row) => {
        // Le particulier a souvent plusieurs chantiers avec le même artisan : le chantier d'abord.
        const byChantier = basePath === "/mon-espace/messages";
        const preview = row.last_hidden
          ? t.hiddenPreview
          : messagePreview(row.last_kind, row.last_body);
        return (
          <li key={row.chantier_id}>
            <Link
              href={`${basePath}/${row.chantier_id}` as AnyRoute}
              aria-current={row.chantier_id === activeId ? "page" : undefined}
              className="flex items-center gap-3 px-4 py-4 hover:bg-background focus-visible:bg-background focus-visible:outline-none aria-[current=page]:bg-background sm:px-5"
            >
              <ArtisanPhoto
                url={row.other_avatar_path ? (avatarUrls.get(row.other_avatar_path) ?? null) : null}
                name={row.other_name}
                className="size-11 shrink-0 rounded-full"
                initialsClassName="text-sm"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className={`truncate ${row.unread ? "font-semibold" : "font-medium"}`}>
                    {byChantier ? row.title : row.other_name}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatListDate(row.last_at, now)}
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-1.5">
                  <p className="truncate text-xs text-muted-foreground">
                    {byChantier ? row.other_name : row.title}
                    {row.blocked_by_me ? ` · ${t.block.tag}` : row.closed && ` · ${t.closedTag}`}
                  </p>
                  {tradeCodes?.[row.chantier_id] && (
                    // iPad couché : la colonne est étroite, le nom passe d'abord.
                    <span className="flex lg:max-xl:hidden">
                      <TradePill code={tradeCodes[row.chantier_id]} small />
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p
                    className={`truncate text-sm ${row.unread ? "font-medium text-foreground" : "text-muted-foreground"}`}
                  >
                    {row.last_mine && t.you}
                    {preview}
                  </p>
                  {row.unread > 0 && (
                    <span className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">
                      {row.unread}
                      <span className="sr-only"> — {t.unread(row.unread)}</span>
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Aperçu du dernier message selon son type (F-331 : vocal, créneaux, demande de photos). */
export function messagePreview(kind: string | null, body: string | null): string | null {
  switch (kind) {
    case "photo":
      return t.photo;
    case "fichier":
      return t.file;
    case "vocal":
      return t.voicePreview;
    case "creneaux":
      return t.slotsPreview;
    case "demande_photos":
      return body ? `${t.photosPreview} : ${body}` : t.photosPreview;
    default:
      return body;
  }
}
