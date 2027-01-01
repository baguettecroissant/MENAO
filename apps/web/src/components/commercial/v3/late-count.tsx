"use client";

import { parisToday, todoCounts } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { setLateCount } from "@/components/app-shell/late-count";
import { commercialQuery } from "@/lib/commercial/queries";
import { useTodo } from "./changes";

/** Donne au menu le nombre de tâches en retard, tenu à jour dès qu'on en coche une. */
export function LateCount() {
  const { data: view } = useQuery(commercialQuery("journee"));
  const todo = useTodo(view?.todo);
  const late = todoCounts(
    todo.filter((x) => !x.done),
    parisToday(),
  ).retard;
  useEffect(() => setLateCount(late), [late]);
  return null;
}
