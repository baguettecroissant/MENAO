"use client";

import { COMMERCIAL_PUSH_TYPES, type CommercialPushType } from "@menao/core";
import { BellOff, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useEmployee } from "@/components/commercial/employee";
import { PencilTick, RealObject } from "@/components/objects/objects";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setPushPreference } from "@/lib/commercial/alert-actions";
import {
  currentSubscription,
  disablePush,
  enablePush,
  pushSupport,
  type PushSupport,
} from "@/lib/commercial/push-client";

const t = fr.commercialField.moments.push;

/**
 * Activer les notifications sur ce téléphone et choisir ce que l'on reçoit (ADR 0396). L'e-mail
 * et la cloche restent toujours actifs.
 */
export function PushSettings({ prefs }: { prefs: Record<CommercialPushType, boolean> }) {
  const router = useRouter();
  const employee = useEmployee();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [values, setValues] = useState(prefs);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const s = pushSupport();
    let alive = true;
    currentSubscription()
      .then((sub) => {
        if (!alive) return;
        setSupport(s);
        setActive(Boolean(sub) && Notification.permission === "granted");
      })
      .catch(() => alive && setSupport(s));
    return () => {
      alive = false;
    };
  }, []);

  function enable() {
    setMessage(null);
    startTransition(async () => {
      const result = await enablePush();
      if (result === "ok") {
        setActive(true);
        router.refresh();
      } else {
        setMessage(
          result === "denied" ? t.denied : result === "unsupported" ? t.unsupported : t.unavailable,
        );
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex items-center gap-5 rounded-card bg-surface p-5 shadow-card">
        <RealObject name="telephone" className="h-28 w-16" />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5">
          <h2 className="relative text-lg leading-snug font-semibold">
            {active ? t.enabled : t.card}
            {active && <PencilTick className="absolute -top-1 -right-7 w-6" />}
          </h2>
          {support === "unsupported" ? (
            <p className="text-sm text-label">{t.unsupported}</p>
          ) : support === "denied" ? (
            <p className="text-sm text-label">{t.denied}</p>
          ) : active ? (
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await disablePush();
                  setActive(false);
                  router.refresh();
                })
              }
            >
              <BellOff aria-hidden="true" className="size-4" />
              {t.disable}
            </Button>
          ) : (
            <>
              <p className="text-sm text-label">{t.cardText}</p>
              <Button
                type="button"
                variant="secondary"
                data-demo-block="save"
                disabled={pending || support === null}
                onClick={enable}
              >
                {pending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
                {pending ? t.enabling : t.enable}
              </Button>
            </>
          )}
        </div>
      </section>
      {message && <Alert tone="info">{message}</Alert>}
      <section className="overflow-hidden rounded-card bg-surface shadow-card">
        <h2 className="px-4 pt-3.5 pb-1.5 text-[1.0625rem] font-semibold">{t.choose}</h2>
        <ul>
          {COMMERCIAL_PUSH_TYPES.map((type) => {
            const [label, hint] = (employee ? t.typesEmployee[type] : null) ??
              t.types[type] ?? [type, ""];
            const on = values[type];
            return (
              <li key={type} className="flex items-center gap-3 border-t border-border px-4 py-3">
                <span className="flex flex-1 flex-col">
                  <span className="text-[0.9375rem] font-semibold">{label}</span>
                  <span className="text-[0.8125rem] text-muted-foreground">{hint}</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={label}
                  data-demo-block="save"
                  onClick={() => {
                    const next = !on;
                    setValues({ ...values, [type]: next });
                    void setPushPreference(type, next);
                  }}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-success" : "bg-border-strong"}`}
                >
                  <span
                    className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-[left] ${on ? "left-[1.375rem]" : "left-0.5"}`}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <p className="text-sm text-muted-foreground">{t.iphone}</p>
    </div>
  );
}
