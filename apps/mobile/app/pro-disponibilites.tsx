import { Palmtree, RefreshCw } from "lucide-react-native";
import { View } from "react-native";
import { AbsencesManager, nextAbsence } from "@/components/availability/absences-manager";
import { CalendarSync } from "@/components/availability/calendar-sync";
import { HoursEditor } from "@/components/availability/hours-editor";
import {
  PhoneCalendarSettings,
  usePhoneCalendar,
} from "@/components/availability/phone-calendar-card";
import { PlanningConfirm } from "@/components/availability/planning-confirm";
import { StatusCard } from "@/components/availability/status-card";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup } from "@/components/pro/fold";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { formatAgo } from "@/lib/format";
import { loadAvailability, type Availability } from "@/lib/pro-availability";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAvailability;

/**
 * « Mes disponibilités » de l'artisan (F-44 ; F-455, ADR 0616), comme sur le site : recevoir ou non
 * des demandes, la semaine d'un coup d'œil, puis les congés et l'agenda du téléphone (ADR 0203),
 * chacun sur sa ligne, et « Mon planning est à jour » (ADR 0105). Aucun lien vers les pages du site
 * (règle 10).
 */
function AvailabilityScreen() {
  const [data, reload] = useFocusData(loadAvailability);

  if (data === undefined) return <FicheSkeleton title={t.title} />;
  return (
    <FicheScreen title={t.title} onRefresh={reload}>
      {data === null ? (
        <Notice tone="error">{t.error}</Notice>
      ) : (
        <>
          <StatusCard
            status={data.status}
            paused={data.paused}
            availableFrom={data.availableFrom}
            today={data.today}
            onChanged={reload}
          />
          <HoursEditor initial={data.hours} onSaved={reload} />
          <FoldGroup>
            <Fold
              icon={Palmtree}
              title={t.absences.title}
              detail={nextAbsence(data.absences)}
              action={t.absences.open}
            >
              <AbsencesManager absences={data.absences} today={data.today} onChanged={reload} />
            </Fold>
            <CalendarLine feed={data.feed} onChanged={reload} />
          </FoldGroup>
          <PlanningConfirm />
        </>
      )}
    </FicheScreen>
  );
}

/** L'agenda du téléphone : relié ou non, le calendrier de ce téléphone, puis l'abonnement. */
function CalendarLine({
  feed,
  onChanged,
}: {
  feed: Availability["feed"];
  onChanged: () => Promise<void>;
}) {
  const phone = usePhoneCalendar();
  const p = t.phone;
  const linked = phone.linked || feed !== null;
  return (
    <Fold
      icon={RefreshCw}
      title={p.title}
      {...(phone.lost
        ? { alert: p.lost }
        : {
            detail: phone.linked
              ? p.linked(phone.last && formatAgo(phone.last))
              : feed
                ? p.feedLinked(feed.lastReadAt && formatAgo(feed.lastReadAt))
                : p.brief,
          })}
      action={linked || phone.lost ? undefined : p.open}
    >
      <PhoneCalendarSettings phone={phone} />
      {phone.ready ? <View style={separator} /> : null}
      <CalendarSync feed={feed} onChanged={onChanged} />
    </Fold>
  );
}

const separator = { height: 1, backgroundColor: theme.colors.border };

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("agenda", AvailabilityScreen);
