import { PageLoading } from "@/components/page-loading";

/**
 * « Demander à MENAO » : affiché dès le clic, le temps que la conversation et les plans arrivent
 * (F-269, point P2-59 : plusieurs secondes sans retour visuel).
 */
export default function Loading() {
  return <PageLoading />;
}
