import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { InterTight_700Bold } from "@expo-google-fonts/inter-tight";
import { ARTISAN_SIGNUP_DRAFT_KEY, signupPending } from "@menao/core";
import { router, Stack, usePathname, useRootNavigationState } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AnimatedSplash } from "@/components/animated-splash";
import { AvatarFramerHost } from "@/components/avatar-framer";
import { AgentNews } from "@/components/pro/agent/agent-bell";
import { CallWatch } from "@/components/pro/agent/call-watch";
import { ShortcutsWatch } from "@/components/pro/agent/shortcuts-watch";
import { PhoneCalendarSync } from "@/components/phone-calendar-sync";
import { PushNotifications } from "@/components/push-notifications";
import { kv } from "@/lib/kv";
import { BelowExamplesBanner, ExamplesBanner } from "@/components/examples";
import { useExamplesActive } from "@/lib/examples";
import { useScreenCacheRestored } from "@/lib/screen-store";
import { SessionProvider, useSession } from "@/lib/session";
import { LiveProvider } from "@/lib/live";
import { UnreadProvider } from "@/lib/unread";
import { SuccessHost, ToastHost } from "@/ui";

// L'écran de démarrage du téléphone reste affiché jusqu'au démarrage animé (ADR 0192), qui prend
// le relais sans saut le temps de charger les polices, la session et les onglets gardés.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  // Refonte « Nette » (ADR 0245) : Inter et Inter Tight, comme les espaces connectés du site.
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    InterTight_700Bold,
  });
  return (
    // Gestes des listes (glisser pour agir, ADR 0196).
    <GestureHandlerRootView style={rootStyles.fill}>
      <SafeAreaProvider>
        <SessionProvider>
          <LiveProvider>
            <UnreadProvider>
              <Root ready={fontsLoaded} />
            </UnreadProvider>
          </LiveProvider>
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Root({ ready }: { ready: boolean }) {
  const { loading, session } = useSession();
  const examples = useExamplesActive();
  // Onglets de la dernière ouverture relus avant le premier écran (ADR 0192).
  const restored = useScreenCacheRestored(loading ? undefined : (session?.user.id ?? null));
  const done = ready && !loading && restored;
  const [splashGone, setSplashGone] = useState(false);
  const hideSplash = useCallback(() => setSplashGone(true), []);
  return (
    <>
      <StatusBar style={!splashGone || examples ? "light" : "dark"} />
      {done ? (
        <>
          {/* Mode exemples (ADR 0184) : bandeau orange en haut, au-dessus de tous les écrans. */}
          <View style={rootStyles.fill}>
            {examples ? <ExamplesBanner /> : null}
            <BelowExamplesBanner active={examples}>
              <Stack screenOptions={{ headerShown: false }}>
                {/* Moment « paiement reçu » en plein écran (lot 101) : déclaré ici, une seule fois. */}
                <Stack.Screen name="pro-paiement-recu" options={PAYMENT_MOMENT_OPTIONS} />
                {/* Discussion avec l'assistante (F-427) : elle monte du bas, comme sur le site. */}
                <Stack.Screen name="pro-assistante" options={AGENT_OPTIONS} />
                <Stack.Screen name="pro-prepare" options={AGENT_OPTIONS} />
                {/* Elle appelle (F-510) : un écran de téléphone, qu'on ne glisse pas par mégarde. */}
                <Stack.Screen name="pro-appel" options={CALL_OPTIONS} />
              </Stack>
            </BelowExamplesBanner>
          </View>
          <PushNotifications />
          <PhoneCalendarSync />
          <SignupGate />
          <AgentNews />
          <CallWatch />
          <ShortcutsWatch />
          <ToastHost />
          <AvatarFramerHost />
          <SuccessHost />
        </>
      ) : null}
      {splashGone ? null : <AnimatedSplash ready={done} onDone={hideSplash} />}
    </>
  );
}

/**
 * Compte Google ou Apple à finaliser (ADR 0108) : « Finaliser mon compte » s'affiche tant que les
 * CGU ne sont pas acceptées, même à la réouverture de l'application, comme le garde du site ; ou
 * l'inscription artisan, si elle a été commencée sur ce téléphone (ADR 0113).
 */
function SignupGate() {
  const { session, signedIn } = useSession();
  const pathname = usePathname();
  const ready = Boolean(useRootNavigationState()?.key);
  const pending = signedIn && signupPending(session?.user.app_metadata);
  useEffect(() => {
    if (!ready || !pending || SIGNUP_SCREENS.includes(pathname)) return;
    let active = true;
    // Inscription artisan commencée sur ce téléphone (ADR 0113) : elle se finalise dans son
    // propre parcours, pas dans « Finaliser mon compte » (compte client).
    kv.get(ARTISAN_SIGNUP_DRAFT_KEY).then((draft) => {
      if (active) router.replace(draft ? "/pro-inscription" : "/finaliser-compte");
    });
    return () => {
      active = false;
    };
  }, [ready, pending, pathname]);
  return null;
}

const SIGNUP_SCREENS = ["/finaliser-compte", "/pro-inscription"];

const rootStyles = StyleSheet.create({ fill: { flex: 1 } });

const AGENT_OPTIONS = { animation: "slide_from_bottom" } as const;
const CALL_OPTIONS = { animation: "fade", gestureEnabled: false } as const;
const PAYMENT_MOMENT_OPTIONS = { presentation: "fullScreenModal", gestureEnabled: true } as const;
