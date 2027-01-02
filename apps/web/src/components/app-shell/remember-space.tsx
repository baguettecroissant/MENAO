"use client";

import { useEffect } from "react";
import { SPACE_COOKIE } from "@/lib/commercial/field-space";

/** Retient l'espace ouvert par un membre de la direction (F-516), pour ses pages de compte. */
export function RememberSpace({ space }: { space: "terrain" | "admin" }) {
  useEffect(() => {
    document.cookie = `${SPACE_COOKIE}=${space}; path=/; max-age=604800; samesite=lax`;
  }, [space]);
  return null;
}
