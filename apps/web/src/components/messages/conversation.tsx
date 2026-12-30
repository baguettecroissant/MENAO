"use client";

import {
  MESSAGE_MAX_LENGTH,
  NO_CONVERSATION_BLOCK,
  fillMessageTemplate,
  type ConversationBlock,
  type ConversationLock,
  type MessageTemplate,
} from "@menao/core";
import {
  ArrowDown,
  Flag,
  FileText,
  Lock,
  Paperclip,
  Plus,
  RotateCw,
  Send,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  Fragment,
  useActionState,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Alert, Button, FieldError, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { frenchSpacing } from "@/lib/site/typography";
import {
  loadOlderMessages,
  markConversationRead,
  postInternalNote,
  postMessage,
  reportMessage,
} from "@/lib/messages/actions";
import {
  ATTACHMENT_ACCEPT,
  uploadMessageAttachment,
  uploadMessageVoice,
} from "@/lib/messages/attachments";
import { createClient } from "@/lib/supabase/client";
import { BlockDrawer, BlockLink, LockedNotice, type BlockAudience } from "./block";
import {
  ActionsPanel,
  AttachTile,
  NoteBubble,
  PhotosRequestCard,
  PhotosRequestForm,
  SlotsCard,
  SlotsPicker,
  TemplatesManager,
  TemplatesPanel,
  type ComposerPanel,
  type ConversationTools,
} from "./rich";
import { VoicePlayer, VoiceRecorder } from "./voice";

const t = fr.messages;

export type ConversationMessage = {
  id: string;
  mine: boolean;
  kind: "texte" | "photo" | "fichier" | "vocal" | "creneaux" | "demande_photos" | "note";
  body: string | null;
  /** URL signée de la pièce jointe (photo ou document PDF). */
  url: string | null;
  hidden: boolean;
  read: boolean;
  /** « Aujourd'hui », « Hier » ou la date, à l'heure de Paris. */
  day: string;
  time: string;
  /**
   * Auteur quand ce n'est pas soi (ADR 0243) : prénom d'un collègue de l'entreprise, ou
   * « Prénom (Entreprise) » d'un membre de l'équipe vu par le client.
   */
  author?: string | null;
  /** Date ISO d'envoi, pour placer le devis dans le fil (F-237). */
  at?: string;
  /** Vocal (F-331) : durée en secondes. */
  durationSeconds?: number | null;
  /** Créneaux proposés (F-331), avec leur libellé à l'heure de Paris. */
  slots?: { iso: string; label: string }[];
  /** Créneau choisi par le client, en clair. */
  chosenSlot?: string | null;
  slotState?: "ouvert" | "choisi" | "remplace" | "expire" | null;
};

/** Carte glissée dans le fil à sa date (le devis du chantier, F-237). */
export type ConversationInsert = { at: string; day: string; node: ReactNode };

/** Réponse préparée : la carte à valider, puis la bulle qui attend son départ et « Annuler ». */
export type ReadyReply = {
  card: ReactNode;
  strip: ReactNode;
  bubble: { body: string; when: string } | null;
};

/** Message affiché avant la réponse du serveur (F-330). */
type Pending = { key: string; body: string; since: number; status: "sending" | "failed" };

/** Élément qui fait défiler la conversation : un panneau à défilement, sinon la page. */
function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let node = el?.parentElement ?? null; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

/**
 * Conversation d'un chantier (F-40) : messages du plus ancien au plus récent, mis à jour en temps
 * réel tant que l'écran est ouvert (Supabase Realtime), marqués lus à l'affichage. Envoi de texte
 * (Entrée pour envoyer, Maj + Entrée pour aller à la ligne), de photos et de documents PDF.
 * Messagerie fiable (F-330) : le message s'affiche dès l'envoi (« Envoi… », « Non envoyé ·
 * Réessayer ») ; l'historique se charge par pages ; un nouveau message ne fait descendre le fil
 * que si l'on est déjà en bas, sinon une pastille « Nouveau message » le signale.
 */
export function Conversation({
  chantierId,
  otherName,
  messages,
  hasOlder = false,
  lock = null,
  block = NO_CONVERSATION_BLOCK,
  example = false,
  insert,
  tools,
  ready,
  onChange,
  onBlockChange,
}: {
  chantierId: string;
  otherName: string;
  messages: ConversationMessage[];
  /** Messages plus anciens que la première page (F-330). */
  hasOlder?: boolean;
  /** Pourquoi l'écriture est fermée : chantier fermé, blocage (F-344) ; null : on peut écrire. */
  lock?: ConversationLock;
  block?: ConversationBlock;
  /** Exemple (ADR 0184) : ni temps réel, ni lecture enregistrée ; saisie et signalement inactifs. */
  example?: boolean;
  /** Carte placée dans le fil à sa date (devis à signer ou signé, F-237). */
  insert?: ConversationInsert | null;
  /** Outils de l'entreprise (F-331) : actions, réponses toutes faites, notes. Absent côté client. */
  tools?: ConversationTools | null;
  /** Réponse préparée par l'assistante (F-483) : sa carte, ou son départ encore annulable. */
  ready?: ReadyReply;
  /**
   * Nouveau message ou pièce jointe : relecture des messages. Par défaut, la page du serveur est
   * relue ; l'écran du navigateur (ADR 0415) relit seulement la conversation.
   */
  onChange?: () => void;
  /** Personne bloquée ou débloquée : toutes ses conversations sont relues. */
  onBlockChange?: () => void;
}) {
  const router = useRouter();
  const [blocking, setBlocking] = useState(false);
  const audience: BlockAudience = tools ? "artisan" : "client";
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const reload = () => (onChangeRef.current ? onChangeRef.current() : router.refresh());
  const listRef = useRef<HTMLOListElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const firstScroll = useRef(true);
  const [newBelow, setNewBelow] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const sent = useRef(0);

  // Pages plus anciennes, chargées à la demande et gardées tant que l'écran est ouvert.
  const [older, setOlder] = useState<ConversationMessage[]>([]);
  const [moreOlder, setMoreOlder] = useState<boolean | null>(null);
  const [olderState, setOlderState] = useState<"idle" | "loading" | "failed">("idle");
  const anchor = useRef<{ id: string; top: number } | null>(null);
  const shown = mergeMessages(older, messages);
  const canLoadOlder = moreOlder ?? hasOlder;

  const lastId = messages.at(-1)?.id ?? null;
  const lastMine = messages.at(-1)?.mine ?? false;
  const lastReadMine = [...shown].reverse().find((m) => m.mine && m.read)?.id ?? null;

  // Temps réel : seulement tant que la conversation est affichée (F-40).
  useEffect(() => {
    if (example) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`messages:${chantierId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `chantier_id=eq.${chantierId}`,
        },
        () => (onChangeRef.current ? onChangeRef.current() : router.refresh()),
      )
      // Notes internes (F-331) : la RLS ne les envoie qu'à l'entreprise.
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chantier_notes",
          filter: `chantier_id=eq.${chantierId}`,
        },
        () => (onChangeRef.current ? onChangeRef.current() : router.refresh()),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [chantierId, router, example]);

  // Bas du fil visible ou non : décide du défilement et de la pastille.
  useEffect(() => {
    const end = endRef.current;
    if (!end || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        atBottom.current = entry?.isIntersecting ?? true;
        if (atBottom.current) setNewBelow(false);
      },
      { rootMargin: "0px 0px 160px 0px" },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, []);

  // Nouveau dernier message : lu, et le fil descend seulement si l'on était en bas.
  useEffect(() => {
    if (!example) void markConversationRead(chantierId);
    if (firstScroll.current || atBottom.current || lastMine) {
      firstScroll.current = false;
      endRef.current?.scrollIntoView({ block: "end" });
    } else {
      setNewBelow(true);
    }
  }, [chantierId, lastId, lastMine, example]);

  // Page précédente ajoutée en haut : le message lu reste à la même place à l'écran.
  useLayoutEffect(() => {
    const saved = anchor.current;
    if (!saved) return;
    anchor.current = null;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-message="${saved.id}"]`);
    if (!el) return;
    const delta = el.getBoundingClientRect().top - saved.top;
    const parent = scrollParent(el);
    if (parent) parent.scrollTop += delta;
    else window.scrollBy(0, delta);
  }, [older]);

  async function showOlder() {
    const first = shown.find((m) => m.at);
    if (!first?.at || olderState === "loading") return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-message="${first.id}"]`);
    setOlderState("loading");
    const page = await loadOlderMessages(chantierId, first.at);
    if (!page) {
      setOlderState("failed");
      return;
    }
    anchor.current = el ? { id: first.id, top: el.getBoundingClientRect().top } : null;
    setOlder((list) => [...page.messages, ...list]);
    setMoreOlder(page.hasOlder);
    setOlderState("idle");
  }

  async function send(body: string, retryKey?: string) {
    const key = retryKey ?? `envoi-${++sent.current}`;
    setPending((list) => [
      ...list.filter((p) => p.key !== key),
      { key, body, since: Date.now(), status: "sending" },
    ]);
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));
    const result = await postMessage(chantierId, body);
    if ("error" in result) {
      setPending((list) => list.map((p) => (p.key === key ? { ...p, status: "failed" } : p)));
      // L'écriture a pu se fermer entre-temps (F-344) : l'écran le montre.
      reload();
      return result.error;
    }
    reload();
    return null;
  }

  // Message arrivé du serveur (même texte, envoyé depuis) : sa bulle provisoire n'est plus montrée.
  const waiting = pending.filter(
    (p) =>
      p.status === "failed" ||
      !messages.some(
        (m) => m.mine && m.body === p.body && m.at && Date.parse(m.at) >= p.since - 120_000,
      ),
  );
  const leaving = ready?.bubble ?? null;
  const empty = shown.length === 0 && !insert && waiting.length === 0 && !leaving;
  // La carte, puis la bulle : le fil descend, sauf si l'on était remonté lire plus haut.
  const readyState = ready?.card ? "carte" : leaving ? "bulle" : null;
  const readyBefore = useRef<typeof readyState>(null);
  const justOpened = useRef(true);
  useEffect(() => {
    const timer = window.setTimeout(() => (justOpened.current = false), 8000);
    return () => window.clearTimeout(timer);
  }, []);
  useLayoutEffect(() => {
    const follow = justOpened.current || atBottom.current || readyBefore.current !== null;
    readyBefore.current = readyState;
    if (!readyState || !follow) return;
    // Jusqu'au bout : la carte est haute, elle cacherait le dernier message.
    const parent = scrollParent(endRef.current);
    if (parent) parent.scrollTop = parent.scrollHeight;
    else window.scrollTo(0, document.documentElement.scrollHeight);
  }, [readyState]);
  return (
    <div className="flex flex-1 flex-col">
      {canLoadOlder && !example && (
        <div className="flex flex-col items-center gap-2 px-4 pt-4 sm:px-6">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            disabled={olderState === "loading"}
            onClick={() => void showOlder()}
          >
            {olderState === "loading" ? t.olderLoading : t.older}
          </Button>
          {olderState === "failed" && <Alert tone="error">{t.olderFailed}</Alert>}
        </div>
      )}
      {empty ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground sm:px-6">
          {t.noMessages(otherName)}
        </p>
      ) : (
        <ol
          ref={listRef}
          aria-label={t.conversation(otherName)}
          className="flex flex-col gap-3 px-4 py-5 sm:px-6"
        >
          {withInsert(shown, insert).map((item, i, items) => {
            const prev = items[i - 1];
            const dayChip = (i === 0 || prev?.day !== item.day) && (
              <li className="self-center rounded-pill border border-border bg-surface px-3 py-1 text-xs font-semibold text-muted-foreground">
                {item.day}
              </li>
            );
            if (!("id" in item)) {
              return (
                <Fragment key="insert">
                  {dayChip}
                  <li className="w-full max-w-md self-center">{item.node}</li>
                </Fragment>
              );
            }
            const m = item;
            if (m.kind === "note") {
              return (
                <Fragment key={m.id}>
                  {dayChip}
                  <li data-message={m.id} className="w-full max-w-md self-center">
                    <NoteBubble message={m} />
                  </li>
                </Fragment>
              );
            }
            return (
              <Fragment key={m.id}>
                {dayChip}
                <li
                  data-message={m.id}
                  className={`flex max-w-[85%] flex-col gap-1 ${
                    m.mine ? "items-end self-end" : "items-start self-start"
                  }`}
                >
                  {m.author && (
                    <span className="text-xs font-medium text-muted-foreground">{m.author}</span>
                  )}
                  <Bubble
                    message={m}
                    chantierId={chantierId}
                    forClient={!tools && !example}
                    locked={lock !== null}
                    onChange={reload}
                    onSend={send}
                  />
                  <span className="text-[0.6875rem] text-muted-foreground">
                    {m.time}
                    {m.id === lastReadMine && ` · ${t.read}`}
                  </span>
                  {!m.mine && !m.hidden && !example && (
                    <ReportMessage
                      messageId={m.id}
                      otherName={otherName}
                      onBlock={block.canBlock && !block.byMe ? () => setBlocking(true) : undefined}
                    />
                  )}
                </li>
              </Fragment>
            );
          })}
          {waiting.map((p) => (
            <li
              key={p.key}
              className={`flex max-w-[85%] flex-col items-end gap-1 self-end ${
                p.status === "failed" ? "" : "opacity-70"
              }`}
            >
              <p className="rounded-[1.125rem] rounded-br-md bg-ink px-4 py-2.5 text-[0.9375rem] leading-snug break-words whitespace-pre-line text-surface">
                {frenchSpacing(p.body)}
              </p>
              {p.status === "failed" ? (
                <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-danger">
                  {t.notSent} ·
                  <button
                    type="button"
                    onClick={() => void send(p.body, p.key)}
                    className="inline-flex items-center gap-1 rounded-sm underline underline-offset-2 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                  >
                    <RotateCw aria-hidden="true" className="size-3" />
                    {t.retry}
                  </button>
                </span>
              ) : (
                <span role="status" className="text-[0.6875rem] text-muted-foreground">
                  {t.sending}
                </span>
              )}
            </li>
          ))}
          {leaving && (
            <li className="flex max-w-[85%] flex-col items-end gap-1 self-end">
              <p className="rounded-[1.125rem] rounded-br-md bg-ink px-4 py-2.5 text-[0.9375rem] leading-snug break-words whitespace-pre-line text-surface opacity-80">
                {frenchSpacing(leaving.body)}
              </p>
              <span className="text-[0.6875rem] text-muted-foreground">
                {frenchSpacing(leaving.when)}
              </span>
            </li>
          )}
        </ol>
      )}
      <div ref={endRef} />
      {newBelow && (
        <div className="pointer-events-none sticky bottom-24 z-10 flex justify-center">
          <button
            type="button"
            onClick={() => {
              setNewBelow(false);
              endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
            }}
            className="pointer-events-auto inline-flex min-h-10 items-center gap-1.5 rounded-pill bg-ink px-4 text-sm font-semibold text-surface shadow-card focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <ArrowDown aria-hidden="true" className="size-4" />
            {t.newBelow}
          </button>
        </div>
      )}
      {block.canBlock && !block.byMe && (
        <BlockDrawer
          open={blocking}
          onClose={() => setBlocking(false)}
          chantierId={chantierId}
          otherName={otherName}
          audience={audience}
          onChange={onBlockChange}
        />
      )}
      {lock ? (
        <LockedNotice
          lock={lock}
          canUnblock={block.canBlock}
          chantierId={chantierId}
          otherName={otherName}
          audience={audience}
          onChange={onBlockChange}
        />
      ) : example ? (
        <div className="flex flex-col gap-2 pt-3">
          <p className="text-center text-xs text-example-strong">{fr.pro.examples.locked}</p>
          <div inert className="opacity-60">
            <Composer
              chantierId={chantierId}
              onSend={async () => null}
              onChange={onChange}
              tools={tools}
            />
          </div>
        </div>
      ) : (
        <Composer
          chantierId={chantierId}
          onSend={send}
          onChange={reload}
          tools={tools}
          ready={ready}
        />
      )}
    </div>
  );
}

/** Pages anciennes puis page récente, sans doublon, dans l'ordre d'envoi. */
function mergeMessages(
  older: ConversationMessage[],
  recent: ConversationMessage[],
): ConversationMessage[] {
  if (older.length === 0) return recent;
  const ids = new Set(recent.map((m) => m.id));
  return [...older.filter((m) => !ids.has(m.id)), ...recent];
}

/** Messages avec la carte insérée avant le premier message plus récent qu'elle. */
function withInsert(
  messages: ConversationMessage[],
  insert: ConversationInsert | null | undefined,
): (ConversationMessage | ConversationInsert)[] {
  if (!insert) return messages;
  const at = messages.findIndex((m) => m.at !== undefined && m.at > insert.at);
  const index = at === -1 ? messages.length : at;
  return [...messages.slice(0, index), insert, ...messages.slice(index)];
}

function Bubble({
  message: m,
  chantierId,
  forClient,
  locked,
  onChange,
  onSend,
}: {
  message: ConversationMessage;
  chantierId: string;
  forClient: boolean;
  locked: boolean;
  onChange: () => void;
  onSend: (body: string) => Promise<string | null>;
}) {
  // Refonte « Nette » (ADR 0249) : mes bulles en bleu nuit, celles reçues blanches et bordées.
  const tone = m.mine
    ? "rounded-br-md bg-ink text-surface"
    : "rounded-bl-md border border-border bg-surface text-foreground";
  if (m.hidden) {
    return (
      <p className="rounded-card border border-dashed border-border-strong px-4 py-2.5 text-sm text-muted-foreground italic">
        {t.hidden}
      </p>
    );
  }
  if (m.kind === "vocal") {
    return <VoicePlayer url={m.url} durationSeconds={m.durationSeconds ?? null} mine={m.mine} />;
  }
  if (m.kind === "creneaux") {
    return (
      <SlotsCard
        message={m}
        chantierId={chantierId}
        forClient={forClient}
        locked={locked}
        onChange={onChange}
        onSend={onSend}
      />
    );
  }
  if (m.kind === "demande_photos") {
    return (
      <PhotosRequestCard
        message={m}
        chantierId={chantierId}
        forClient={forClient}
        locked={locked}
        onChange={onChange}
      />
    );
  }
  if (m.kind === "photo" && m.url) {
    return (
      <a
        href={m.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block overflow-hidden rounded-xl border border-border focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation Vercel (spec §4.4) */}
        <img src={m.url} alt={t.openPhoto} className="max-h-64 w-auto object-cover" />
      </a>
    );
  }
  if (m.kind === "fichier" && m.url) {
    return (
      <a
        href={m.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t.openFile}
        className={`inline-flex min-h-touch items-center gap-2 rounded-[1.125rem] px-4 py-2.5 text-sm font-medium underline-offset-2 hover:underline ${tone}`}
      >
        <FileText aria-hidden="true" className="size-4 shrink-0" />
        {t.file}
      </a>
    );
  }
  return (
    <p
      className={`rounded-[1.125rem] px-4 py-2.5 text-[0.9375rem] leading-snug break-words whitespace-pre-line ${tone}`}
    >
      {frenchSpacing(m.body ?? "")}
    </p>
  );
}

function Composer({
  chantierId,
  onSend,
  onChange,
  tools,
  ready,
}: {
  chantierId: string;
  ready?: ReadyReply;
  /** Envoi (F-330) : le message s'affiche aussitôt ; renvoie l'erreur à montrer, sinon null. */
  onSend: (body: string) => Promise<string | null>;
  onChange?: () => void;
  tools?: ConversationTools | null;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<ComposerPanel>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [recording, setRecording] = useState(false);
  const [templates, setTemplates] = useState<MessageTemplate[]>(tools?.templates ?? []);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const changed = () => (onChange ? onChange() : router.refresh());
  const attachment = useAttachment(chantierId, changed);
  const fill = (text: string) =>
    fillMessageTemplate(text, { firstName: tools?.firstName, visit: tools?.visitLabel });

  function putInComposer(text: string) {
    setBody(text);
    setPanel(null);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  async function sendVoice(blob: Blob, duration: number) {
    const status = await uploadMessageVoice(chantierId, blob, duration);
    if (status === "ok") {
      changed();
      return null;
    }
    return t.attachErrors[status as keyof typeof t.attachErrors] ?? t.voice.failed;
  }

  async function submit(text: string) {
    setBody("");
    setError(null);
    if (noteMode) {
      const result = await postInternalNote(chantierId, text);
      if ("error" in result) {
        setBody(text);
        setError(result.error);
        return;
      }
      setNoteMode(false);
      changed();
      return;
    }
    setError(await onSend(text));
  }

  const panelNode =
    !tools || panel === null ? null : panel === "actions" ? (
      <ActionsPanel
        tools={tools}
        attach={<AttachTile inputId={attachment.inputId} input={attachment.input} />}
        onPick={setPanel}
        onAddress={() => tools.address && putInComposer(t.actions.addressText(tools.address))}
        onNote={() => {
          setNoteMode(true);
          setPanel(null);
          requestAnimationFrame(() => textareaRef.current?.focus());
        }}
        onClose={() => setPanel(null)}
      />
    ) : panel === "templates" ? (
      <TemplatesPanel
        templates={templates}
        fill={fill}
        canManage={tools.canManageTemplates}
        onSend={(text) => {
          setPanel(null);
          void submit(text);
        }}
        onEdit={putInComposer}
        onManage={() => setPanel("manage")}
        onClose={() => setPanel(null)}
      />
    ) : panel === "manage" ? (
      <TemplatesManager
        templates={templates}
        onSaved={(list) => {
          setTemplates(list);
          setPanel("templates");
        }}
        onClose={() => setPanel("templates")}
      />
    ) : panel === "slots" ? (
      <SlotsPicker
        chantierId={chantierId}
        onDone={() => {
          setPanel(null);
          changed();
        }}
        onClose={() => setPanel(null)}
      />
    ) : (
      <PhotosRequestForm
        chantierId={chantierId}
        onDone={() => {
          setPanel(null);
          changed();
        }}
        onClose={() => setPanel(null)}
      />
    );

  const roundButton =
    "flex size-12 shrink-0 items-center justify-center rounded-full border border-border-strong text-primary-strong hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  const chips =
    tools && !ready?.card && !noteMode && !body && panel === null ? templates.slice(0, 3) : [];

  return (
    // Au téléphone, la saisie prend la place de la barre du bas (F-454 ; particulier, F-461).
    <div
      data-dock=""
      className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-border bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6"
    >
      {ready?.card ?? ready?.strip}
      {panelNode}
      {attachment.status}
      {error && <FieldError id="message-error">{error}</FieldError>}
      {noteMode && (
        <p className="flex items-center justify-between gap-2 rounded-input bg-warning-soft px-3 py-2 text-xs font-semibold">
          <span className="flex items-center gap-1.5">
            <Lock aria-hidden="true" className="size-3.5" />
            {t.note.mode}
          </span>
          <button
            type="button"
            onClick={() => setNoteMode(false)}
            className="shrink-0 rounded-sm underline underline-offset-2 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            {t.note.leave}
          </button>
        </p>
      )}
      {chips.length > 0 && (
        <ul aria-label={t.templates.title} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {chips.map((tpl, i) => (
            <li key={`${tpl.title}-${i}`} className="shrink-0">
              <button
                type="button"
                onClick={() => putInComposer(fill(tpl.body))}
                className="min-h-9 rounded-pill border border-border bg-background px-3 text-[0.8125rem] font-semibold whitespace-nowrap hover:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                {tpl.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        noValidate
        // Au téléphone, une réponse prête prend toute la place : « Non merci » rend la saisie.
        className={`flex flex-wrap items-end gap-2 ${ready?.card ? "max-sm:hidden" : ""}`}
        onSubmit={(event) => {
          event.preventDefault();
          const text = body.trim();
          if (text) void submit(text);
        }}
      >
        {!recording &&
          (tools ? (
            <>
              <button
                type="button"
                aria-label={t.actions.open}
                aria-expanded={panel === "actions"}
                onClick={() => setPanel(panel === "actions" ? null : "actions")}
                className={roundButton}
              >
                <Plus aria-hidden="true" className="size-5" />
              </button>
              <button
                type="button"
                aria-label={t.templates.open}
                aria-expanded={panel === "templates" || panel === "manage"}
                onClick={() => setPanel(panel === "templates" ? null : "templates")}
                // Au téléphone et sur iPad couché : dans « + », pour laisser la place au message.
                className={`${roundButton} max-sm:hidden lg:max-xl:hidden`}
              >
                <Zap aria-hidden="true" className="size-5" />
              </button>
            </>
          ) : (
            <label
              htmlFor={attachment.inputId}
              className={`${roundButton} cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20`}
            >
              <Paperclip aria-hidden="true" className="size-5" />
              <span className="sr-only">{t.attach}</span>
              {attachment.input}
            </label>
          ))}
        {!recording && (
          <>
            <label htmlFor="message-body" className="sr-only">
              {t.composerLabel}
            </label>
            <textarea
              ref={textareaRef}
              id="message-body"
              name="body"
              rows={1}
              maxLength={MESSAGE_MAX_LENGTH}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={noteMode ? t.note.placeholder : t.composerPlaceholder}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "message-error" : undefined}
              className={`${inputClasses} max-h-40 min-h-12 min-w-0 flex-1 resize-none rounded-[1.5rem] py-3 placeholder:truncate ${
                noteMode ? "border-warning bg-warning-soft" : "bg-background"
              }`}
            />
          </>
        )}
        {body.trim() || noteMode ? (
          <Button
            type="submit"
            block={false}
            disabled={!body.trim()}
            className="size-12 shrink-0 !rounded-full !px-0"
          >
            <Send aria-hidden="true" className="size-5" />
            <span className="sr-only">{noteMode ? t.note.send : t.send}</span>
          </Button>
        ) : (
          <VoiceRecorder onRecorded={sendVoice} onActiveChange={setRecording} />
        )}
      </form>
    </div>
  );
}

/** Champ « Joindre une photo ou un PDF » et état de l'envoi de la pièce jointe. */
function useAttachment(chantierId: string, onDone: () => void) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(file: File) {
    setBusy(true);
    setError(null);
    const status = await uploadMessageAttachment(chantierId, file);
    setBusy(false);
    if (status === "ok") onDone();
    else setError(t.attachErrors[status as keyof typeof t.attachErrors] ?? t.attachErrors.failed);
  }

  const input = (
    <input
      id={inputId}
      type="file"
      accept={ATTACHMENT_ACCEPT}
      disabled={busy}
      className="sr-only"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void send(file);
      }}
    />
  );
  const status: ReactNode = (
    <>
      {busy && (
        <p role="status" className="text-xs text-muted-foreground">
          {t.uploading}
        </p>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </>
  );
  return { inputId, input, status };
}

/** « Signaler ce message » : motif transmis à l'équipe MENAO (ticket « Message signalé »). */
function ReportMessage({
  messageId,
  otherName,
  onBlock,
}: {
  messageId: string;
  otherName: string;
  /** « Bloquer … » à côté du signalement (F-344) ; absent si la personne ne peut pas bloquer. */
  onBlock?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    reportMessage.bind(null, messageId),
    initialFormState,
  );
  const id = `report-${messageId}`;
  const error = state.fieldErrors?.reason?.[0];

  if (state.success) {
    return (
      <div className="flex flex-col gap-1">
        <Alert tone="success">{state.success}</Alert>
        {onBlock && <BlockLink otherName={otherName} onClick={onBlock} />}
      </div>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-sm text-[0.6875rem] text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <Flag aria-hidden="true" className="size-3" />
        {t.report}
      </button>
    );
  }
  return (
    <form
      action={formAction}
      noValidate
      aria-label={t.report}
      className="flex w-72 max-w-full flex-col gap-2 rounded-input bg-background p-3"
    >
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <label htmlFor={id} className="text-sm font-medium">
        {t.reportLabel}
      </label>
      <textarea
        id={id}
        name="reason"
        rows={3}
        maxLength={1000}
        defaultValue={state.values?.reason}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        className={`${inputClasses} min-h-20 py-2`}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t.reportHint}
      </p>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          block={false}
          size="sm"
          onClick={() => setOpen(false)}
        >
          {t.reportCancel}
        </Button>
        <Button type="submit" block={false} size="sm" disabled={pending}>
          {t.reportSubmit}
        </Button>
      </div>
      {onBlock && <BlockLink otherName={otherName} onClick={onBlock} />}
    </form>
  );
}
