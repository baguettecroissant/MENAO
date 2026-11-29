import { PageLoading } from "@/components/page-loading";

/** Affiché dès le clic, le temps que la page arrive (ADR 0404). */
export default function Loading() {
  return <PageLoading inMain />;
}
