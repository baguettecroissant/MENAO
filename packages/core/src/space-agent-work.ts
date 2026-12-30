/**
 * Suite du travail de l'assistante (F-472, ADR 0635) : réception et réserves, travaux décalés, suivi
 * et photos du client, lien du devis, virements annoncés, dépenses corrigées, suites d'un appel, prix
 * d'un appel d'offres, présentation de la fiche. Mêmes règles que les autres gestes : ce qui part
 * chez un client ou ne se défait pas attend la confirmation de l'artisan.
 */
import { addDays } from "./agenda";
import { agentEuros } from "./agent-quote";
import { wasHeard } from "./agent-heard";
import { PRESENTATION_MIN_LENGTH } from "./onboarding";
import type { ChantierStatus } from "./chantier-state";
import { EXPENSE_CATEGORIES } from "./expense-reading";
import type { AgentAction, AgentPrepared } from "./space-agent-actions";
import type { AgentKit } from "./space-agent-money";
import {
  canShowcase,
  SHOWCASE_BODY_MAX,
  SHOWCASE_TITLE_MAX,
  SHOWCASE_TITLE_MIN,
  showcaseMessage,
} from "./showcase";
import type { AgentToolName } from "./space-agent-tools";
import {
  agentDay,
  agentTime,
  duration,
  minutesSaid,
  needDate,
  needText,
  needTime,
  refuse,
  text,
} from "./space-agent-values";

/** Jour de travaux inscrit à l'agenda. */
export type AgentWorkSlot = { id: string; date: string; start: string; end: string };
export type AgentExpense = {
  id: string;
  title: string;
  supplier: string | null;
  htCents: number | null;
  tvaCents: number | null;
  issuedOn: string;
  paidOn: string | null;
};
export type AgentTransfer = { id: string; chantierId: string; client: string; cents: number };
export type AgentPost = { id: string; tenderId: string; designation: string; unit: string | null };

/** Ce que la base donne au moment d'agir, en plus du carnet de la question. */
export type AgentWorkBook = {
  /** Jours de travaux par chantier, relus juste avant de les déplacer. */
  travaux: Map<string, AgentWorkSlot[]>;
  depenses: Map<string, AgentExpense>;
  virements: Map<string, AgentTransfer>;
  /** Postes d'un appel d'offres lu pendant la question. */
  postes: Map<string, AgentPost>;
  /** Lien du devis envoyé, par chantier. */
  liens: Map<string, string>;
};
export const emptyAgentWorkBook = (): AgentWorkBook => ({
  travaux: new Map(),
  depenses: new Map(),
  virements: new Map(),
  postes: new Map(),
  liens: new Map(),
});

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/**
 * Travaux décalés : le premier jour déplacé va au nouveau jour, les suivants gardent leur écart en
 * jours travaillés. Ni week-end (sauf si le chantier y travaillait déjà), ni jour d'absence.
 */
export function shiftWorkDays(
  slots: readonly AgentWorkSlot[],
  to: string,
  absences: readonly { startsOn: string; endsOn: string }[] = [],
): AgentWorkSlot[] {
  const sorted = [...slots].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  if (!first) return [];
  const weekends = new Set<number>(
    sorted.map((s) => weekday(s.date)).filter((d) => d === 0 || d === 6),
  );
  const worked = (date: string) => ![0, 6].includes(weekday(date)) || weekends.has(weekday(date));
  const open = (date: string) =>
    worked(date) && !absences.some((a) => a.startsOn <= date && date <= a.endsOn);
  const moved = new Map([[first.date, to]]);
  let before = first.date;
  let last = to;
  for (const { date } of sorted) {
    if (moved.has(date)) continue;
    let gap = 0;
    for (let d = addDays(before, 1); d <= date; d = addDays(d, 1)) if (worked(d)) gap++;
    let next = last;
    for (let left = Math.max(gap, 1), tries = 0; left > 0 && tries < 400; tries++) {
      next = addDays(next, 1);
      if (open(next)) left--;
    }
    moved.set(date, next);
    before = date;
    last = next;
  }
  return sorted.map((s) => ({ ...s, date: moved.get(s.date) ?? s.date }));
}

const HANDED = new Set(["travaux_termines", "reserves_a_lever"]);
const TRANSFER_WAITS = "L'étape sera réglée et sa facture se fera en même temps";

/** Prépare un de ces gestes ; `null` : cet outil n'en est pas un. */
export function prepareAgentWork(tool: AgentToolName, kit: AgentKit): AgentPrepared | null {
  const { input, book, today, heard, find, site, who, about } = kit;
  const single = (action: AgentAction): AgentPrepared => ({ ok: true, actions: [action] });
  const pastDay = (key: string) => {
    const day = input[key] ? needDate(input, key) : today;
    return day > today ? refuse(`${key} : aujourd'hui ou avant`) : day;
  };

  switch (tool) {
    case "noter_reception": {
      const c = site();
      if (c.origin !== "client") {
        refuse(
          "client MENAO : c'est lui qui fait la réception depuis son espace ; declarer_travaux_termines l'y invite, envoyer_message le lui rappelle",
        );
      }
      if (!HANDED.has(c.status)) {
        refuse("la réception se note une fois les travaux déclarés terminés");
      }
      const day = pastDay("le");
      const reserves = text(input, "reserves", 2000);
      return single({
        kind: "reception",
        args: { chantier_id: c.id, le: day, ...(reserves ? { reserves } : {}) },
        view: {
          titre: `Réception des travaux chez ${who(c)}`,
          fait: `Réception notée chez ${who(c)}`,
          details: [
            ...about(c),
            `Faite ${day === today ? "aujourd'hui" : `le ${agentDay(day, today)}`}`,
            reserves ? `Réserves : ${reserves}` : "Sans réserve",
          ],
          bouton: "Noter la réception",
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "lever_reserves": {
      const c = site();
      if (c.status !== "reserves_a_lever") refuse("aucune réserve à lever sur ce chantier");
      const mine = c.origin === "client";
      const day = pastDay("le");
      const body = mine
        ? null
        : (text(input, "texte", 1000) ??
          refuse("texte : ce qui a été repris, en une phrase, pour le client"));
      return single({
        kind: "reserves_levees",
        args: { chantier_id: c.id, le: day, ...(body ? { texte: body } : {}) },
        view: {
          titre: `Réserves levées chez ${who(c)}`,
          fait: mine ? `Réserves levées chez ${who(c)}` : `${who(c)} invité à lever les réserves`,
          details: [...about(c), ...(mine ? [] : ["Le client vérifie, puis confirme"])],
          bouton: mine ? "Noter la levée" : "Prévenir le client",
          ...(body ? { texte: body, max: 1000 } : {}),
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "decaler_travaux": {
      const c = site();
      const to = needDate(input, "nouveau_debut");
      if (to < today) refuse("nouveau_debut : aujourd'hui ou après");
      const from = input.a_partir_du ? needDate(input, "a_partir_du") : today;
      const slots = (book.travaux.get(c.id) ?? []).filter((s) => s.date >= from);
      if (slots.length === 0) {
        return refuse("aucun jour de travaux à venir sur ce chantier : planifier_travaux d'abord");
      }
      if (slots.length > 60) refuse("60 jours au plus");
      const moved = shiftWorkDays(slots, to, [...book.absences.values()]);
      const days = (list: readonly AgentWorkSlot[]) => {
        const all = [...new Set(list.map((s) => s.date))].sort();
        const [one = to] = all;
        const last = all.at(-1) ?? one;
        return one === last
          ? agentDay(one, today)
          : `${all.length} jours, du ${agentDay(one, today)} au ${agentDay(last, today)}`;
      };
      if (days(moved) === days(slots)) refuse("les travaux sont déjà ces jours-là");
      return single({
        kind: "decaler_travaux",
        args: {
          chantier_id: c.id,
          jours: moved.map((s) => ({ id: s.id, date: s.date, debut: s.start, fin: s.end })),
        },
        view: {
          titre: `Décaler les travaux chez ${who(c)}`,
          fait: `Travaux décalés chez ${who(c)}`,
          details: [
            ...about(c),
            `Avant : ${days(slots)}`,
            `Maintenant : ${days(moved)}`,
            "Le client n'est pas encore prévenu",
          ],
          bouton: "Décaler",
          chantier: c.id,
        },
        direct: true,
        modele: moved.map((s) => s.date).join(", "),
      });
    }

    case "ecrire_suivi": {
      const c = site();
      const body = needText(input, "texte", 2000);
      const seen = c.origin === "menao";
      return single({
        kind: "journal_client",
        args: { chantier_id: c.id, texte: body },
        view: {
          titre: `Suivi du chantier de ${who(c)}`,
          fait: `Suivi du chantier de ${who(c)} complété`,
          details: [...about(c), ...(seen ? [`${who(c)} le lira dans son espace`] : [])],
          bouton: seen ? "Publier" : "Garder",
          texte: body,
          max: 2000,
          chantier: c.id,
        },
        direct: !seen,
      });
    }

    case "demander_photos": {
      const c = site();
      if (c.origin === "client") {
        refuse(
          "ce client n'a pas de compte MENAO : demande-lui les photos par SMS, avec envoyer_message",
        );
      }
      const body = needText(input, "texte", 500);
      return single({
        kind: "demande_photos",
        args: { chantier_id: c.id, texte: body },
        view: {
          titre: `Demander des photos à ${who(c)}`,
          fait: `Photos demandées à ${who(c)}`,
          details: about(c),
          bouton: "Demander les photos",
          texte: body,
          max: 500,
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "montrer_avant_apres": {
      const c = site();
      if (!canShowcase(c.status as ChantierStatus))
        refuse("l'avant et l'après se montrent une fois les travaux finis");
      if (c.origin === "client") {
        refuse(
          "ce client n'a pas de compte MENAO : ouvre-lui le chantier, il y choisit les photos et certifie l'accord de son client",
        );
      }
      const title = needText(input, "titre", SHOWCASE_TITLE_MAX);
      if (title.length < SHOWCASE_TITLE_MIN) refuse("titre : trop court");
      const body = needText(input, "texte", SHOWCASE_BODY_MAX);
      return single({
        kind: "avant_apres",
        args: {
          chantier_id: c.id,
          titre: title,
          texte: body,
          message: showcaseMessage(c.client?.split(" ")[0] ?? null),
        },
        view: {
          titre: `Demander à ${who(c)} de montrer ses travaux`,
          fait: `Demande envoyée à ${who(c)}`,
          details: [
            title,
            "La première et la dernière photo du chantier",
            "Rien n'est visible avant son accord",
          ],
          bouton: "Demander son accord",
          texte: body,
          max: SHOWCASE_BODY_MAX,
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "envoyer_lien_devis": {
      const c = site();
      if (c.origin !== "client") refuse("client MENAO : il a déjà son devis dans son espace");
      if (!c.phone) refuse(`pas de téléphone pour ${who(c)} : demande-le à l'artisan`);
      const link =
        book.liens.get(c.id) ??
        refuse("aucun devis envoyé sur ce chantier : envoyer_devis d'abord");
      const said = needText(input, "texte", 600)
        .replace(/https?:\/\/\S+/g, "")
        .trim();
      const body = `${said}\n${link}`;
      return single({
        kind: "sms",
        args: { chantier_id: c.id, texte: body },
        view: {
          titre: `SMS avec le devis pour ${who(c)}`,
          fait: `SMS avec le devis préparé pour ${who(c)}`,
          details: about(c),
          bouton: "Ouvrir le SMS",
          texte: body,
          max: 2000,
          telephone: c.phone ?? "",
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "verifier_virement": {
      const { it } = find("virement", "virement", book.virements);
      const got = input.recu === true;
      return single({
        kind: "virement",
        args: { id: it.id, recu: got },
        view: {
          titre: got ? `Virement de ${it.client} reçu` : `Virement de ${it.client} pas arrivé`,
          fait: got
            ? `Virement de ${it.client} noté comme reçu`
            : `Virement de ${it.client} noté comme pas arrivé`,
          details: [
            agentEuros(it.cents),
            got ? TRANSFER_WAITS : "Le paiement reste à encaisser, le client peut le refaire",
          ],
          bouton: got ? "Je l'ai bien reçu" : "Il n'est pas arrivé",
          chantier: it.chantierId,
        },
        direct: false,
      });
    }

    case "corriger_depense": {
      const { it } = find("depense", "depense", book.depenses);
      const name = it.supplier ?? it.title;
      const paid = input.payee_le ? pastDay("payee_le") : null;
      const change: Record<string, unknown> = {};
      const said: string[] = [];
      const title = text(input, "objet", 140);
      const supplier = text(input, "fournisseur", 120);
      if (title) {
        change.title = title;
        said.push(title);
      }
      if (supplier) {
        change.supplier_name = supplier;
        said.push(`Chez ${supplier}`);
      }
      const category = EXPENSE_CATEGORIES.find((k) => k === input.categorie);
      if (category) change.category = category;
      if (input.date) {
        change.issued_on = pastDay("date");
        said.push(`Achat du ${agentDay(String(change.issued_on), today)}`);
      }
      if (input.a_payer_le) {
        change.due_on = needDate(input, "a_payer_le");
        change.paid_on = null;
        said.push(`À payer le ${agentDay(String(change.due_on), today)}`);
      }
      if (typeof input.chantier === "string" && input.chantier) {
        const c = input.chantier === "aucun" ? null : site();
        change.chantier_id = c?.id ?? null;
        said.push(c ? `Chantier : ${c.title}` : "Sans chantier");
      }
      if (input.montant !== undefined || input.tva !== undefined) {
        const old = (it.htCents ?? 0) + (it.tvaCents ?? 0);
        const cents = input.montant === undefined ? old : Math.round(Number(input.montant) * 100);
        if (!Number.isFinite(cents) || cents < 1) refuse("montant : en euros, plus grand que zéro");
        if (input.montant !== undefined && !heard.files && !wasHeard(cents / 100, heard.measures)) {
          refuse("montant : seulement celui que l'artisan a dit");
        }
        const before =
          it.htCents && it.tvaCents !== null ? Math.round((it.tvaCents * 10_000) / it.htCents) : 0;
        const rate = typeof input.tva === "number" ? Math.round(input.tva * 100) : before;
        const ht = Math.round((cents * 10_000) / (10_000 + rate));
        change.total_ht_cents = ht;
        change.total_tva_cents = cents - ht;
        said.push(`${agentEuros(cents)} TTC, dont TVA ${agentEuros(cents - ht)}`);
      }
      if (Object.keys(change).length === 0) {
        if (!paid) return refuse("rien à changer : dis ce qui est corrigé");
        if (it.paidOn) refuse("cette dépense est déjà payée");
        return single({
          kind: "depense_payee",
          args: { id: it.id, le: paid },
          view: {
            titre: `${name} : payé`,
            fait: `${name} : noté comme payé`,
            details: [
              agentEuros((it.htCents ?? 0) + (it.tvaCents ?? 0)),
              paid === today ? "Aujourd'hui" : agentDay(paid, today),
            ],
            bouton: "Noter comme payé",
          },
          direct: true,
        });
      }
      if (paid) {
        change.paid_on = paid;
        said.push(`Payée ${paid === today ? "aujourd'hui" : `le ${agentDay(paid, today)}`}`);
      }
      return single({
        kind: "corriger_depense",
        args: { id: it.id, depense: change },
        view: {
          titre: `Corriger la dépense ${name}`,
          fait: `Dépense ${name} corrigée`,
          details: said.length ? said : ["Catégorie changée"],
          bouton: "Corriger",
        },
        direct: true,
      });
    }

    case "supprimer_depense": {
      const { it } = find("depense", "depense", book.depenses);
      return single({
        kind: "supprimer_depense",
        args: { id: it.id },
        view: {
          titre: `Supprimer la dépense ${it.supplier ?? it.title}`,
          fait: `Dépense ${it.supplier ?? it.title} supprimée`,
          details: [
            `${agentEuros((it.htCents ?? 0) + (it.tvaCents ?? 0))}, ${agentDay(it.issuedOn, today)}`,
            "Avec sa pièce jointe, définitivement",
          ],
          bouton: "Supprimer",
        },
        direct: false,
      });
    }

    case "suite_appel": {
      const { id, it } = find("appel", "appel", book.appels);
      if (typeof input.chantier === "string" && input.chantier) {
        const c = site();
        if (c.origin !== "client" || !c.clientId) {
          refuse("un appel se range chez un client de l'entreprise seulement");
        }
        return single({
          kind: "appel_chantier",
          args: { appel_id: id, chantier_id: c.id },
          view: {
            titre: `Ranger l'appel de ${it.caller}`,
            fait: `Appel de ${it.caller} rangé dans ${c.title}`,
            details: about(c),
            bouton: "Ranger",
            chantier: c.id,
          },
          direct: true,
        });
      }
      const date = needDate(input, "date");
      const time = needTime(input, "heure");
      if (date < today) refuse("date : à partir d'aujourd'hui");
      const minutes = duration(input, 60);
      const place = text(input, "lieu", 120);
      return single({
        kind: "appel_rdv",
        args: {
          appel_id: id,
          date,
          heure: time,
          duree: minutes,
          ...(place ? { lieu: place } : {}),
        },
        view: {
          titre: `Rendez-vous avec ${it.caller}`,
          fait: `Rendez-vous avec ${it.caller} inscrit à l'agenda`,
          details: [
            `${agentDay(date, today)} à ${agentTime(time)}, ${minutesSaid(minutes)}`,
            ...(place ? [place] : []),
            "Cette personne n'est pas prévenue : appelez-la",
          ],
          bouton: "Fixer le rendez-vous",
        },
        direct: false,
      });
    }

    case "chiffrer_appel_offres": {
      const rows = Array.isArray(input.postes) ? (input.postes as Record<string, unknown>[]) : [];
      if (rows.length === 0 || rows.length > 100) refuse("postes : de 1 à 100");
      const posts = rows.map((r) => {
        const ref = typeof r?.poste === "string" ? r.poste : "";
        const key = kit.refs.id("poste", ref);
        const post =
          (key ? book.postes.get(key) : undefined) ??
          refuse(`${ref || "poste"} : repère inconnu, lis d'abord ce dossier`);
        const price = Number(r.prix);
        if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
          refuse(`${ref} : prix unitaire HT en euros attendu`);
        }
        return { post, cents: Math.round(price * 100), guessed: !wasHeard(price, heard.prices) };
      });
      const tenderId = posts[0]?.post.tenderId;
      if (posts.some((p) => p.post.tenderId !== tenderId)) refuse("un seul dossier à la fois");
      const guessed = posts.filter((p) => p.guessed).length;
      return single({
        kind: "prix_appel_offres",
        args: {
          appel_offres_id: tenderId,
          postes: posts.map((p) => ({ id: p.post.id, prix_cents: p.cents })),
        },
        view: {
          titre: `Mettre ${posts.length > 1 ? `${posts.length} prix` : "un prix"} à l'appel d'offres`,
          fait: `${posts.length > 1 ? `${posts.length} prix posés` : "Prix posé"} dans l'appel d'offres`,
          details: [
            ...posts
              .slice(0, 6)
              .map(
                (p) =>
                  `${p.post.designation.slice(0, 90)} : ${agentEuros(p.cents)} HT${p.post.unit ? ` par ${p.post.unit}` : ""}`,
              ),
            ...(posts.length > 6 ? [`Et ${posts.length - 6} autres`] : []),
            ...(guessed ? [`${guessed > 1 ? `${guessed} prix` : "Un prix"} à vérifier`] : []),
          ],
          bouton: "Poser les prix",
          lien: { ecran: "appel_offres", id: tenderId ?? "" },
        },
        direct: true,
      });
    }

    case "ecrire_presentation": {
      const body = needText(input, "texte", 2000);
      if (body.length < PRESENTATION_MIN_LENGTH) {
        refuse(`texte : ${PRESENTATION_MIN_LENGTH} caractères au moins`);
      }
      return single({
        kind: "vitrine",
        args: { texte: body },
        view: {
          titre: "Présentation de votre fiche",
          fait: "Présentation de votre fiche changée",
          details: ["Visible de tous sur votre fiche"],
          bouton: "Publier",
          texte: body,
          max: 2000,
          lien: { ecran: "fiche" },
        },
        direct: false,
      });
    }

    default:
      return null;
  }
}
