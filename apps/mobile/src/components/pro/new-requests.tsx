import { inboxGroups, isExampleId, shortTitle } from "@menao/core";
import { router } from "expo-router";
import { CalendarCheck, Inbox } from "lucide-react-native";
import { View } from "react-native";
import { GroupTitle, Swipe } from "@/components/list-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { LiveRequestCard } from "@/components/pro/request-live";
import { fr } from "@/i18n/fr";
import { prefetchOpportunity } from "@/lib/prefetch";
import { loadInbox } from "@/lib/pro-requests";
import { useFocusData } from "@/lib/use-focus-data";
import { theme } from "@/ui/theme";

const t = fr.proRequests;
const { spacing } = theme;

const useInbox = () => useFocusData(loadInbox, undefined, "tab:demandes")[0];

/** En tête de Chantiers : un chantier commence par une demande. Rien quand aucune n'attend. */
export function NewRequests() {
  const rows = useInbox();
  const now = new Date();
  const { open } = inboxGroups(rows ?? [], now);
  if (open.length === 0) return null;
  return (
    <View style={{ gap: spacing(4) }}>
      <GroupTitle title={t.newTitle} count={open.length} strong />
      {open.map((r, i) => {
        const title = (r.summary && shortTitle(r.summary)) || r.trade_label || t.detailTitle;
        return (
          <Swipe
            key={r.request_id}
            rounded
            enabled={!isExampleId(r.request_id)}
            actions={[
              {
                label: fr.proLists.swipe.answer,
                icon: CalendarCheck,
                tone: "primary",
                onPress: () =>
                  router.push({
                    pathname: "/opportunite/[id]/rendez-vous",
                    params: { id: r.request_id, client: r.client_first_name ?? "" },
                  }),
              },
            ]}
          >
            <LiveRequestCard
              request={r}
              now={now}
              first={i === 0}
              onPressIn={() => prefetchOpportunity(r.request_id, title)}
              onPress={() =>
                router.push({ pathname: "/opportunite/[id]", params: { id: r.request_id } })
              }
            />
          </Swipe>
        );
      })}
    </View>
  );
}

/** En bas de Chantiers : toutes les demandes, avec celles déjà traitées. */
export function AllRequestsRow() {
  const rows = useInbox();
  if (!rows?.length) return null;
  return (
    <FoldGroup>
      <FoldRow
        icon={Inbox}
        title={t.allTitle}
        detail={fr.proLiveRequests.doneCount(rows.length)}
        onPress={() => router.push("/pro-demandes")}
      />
    </FoldGroup>
  );
}
