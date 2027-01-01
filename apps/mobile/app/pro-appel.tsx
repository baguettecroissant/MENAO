import { Redirect } from "expo-router";
import { CallScreen } from "@/components/pro/agent/call-screen";
import { useExamplesActive } from "@/lib/examples";
import { useSession } from "@/lib/session";

/** L'assistante appelle (F-510, ADR 0669). L'adresse n'ouvre que l'écran : elle ne décroche rien. */
export default function Appel() {
  const { role } = useSession();
  const example = useExamplesActive();
  return role === "artisan" && !example ? <CallScreen /> : <Redirect href="/" />;
}
