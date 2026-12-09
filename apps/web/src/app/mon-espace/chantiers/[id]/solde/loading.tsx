import { PageLoading } from "@/components/page-loading";

/** Affiché dès le clic, le temps que la page arrive (ADR 0404) : pas de clic « sans effet » (F-264). */
export default function Loading() {
  return <PageLoading />;
}
