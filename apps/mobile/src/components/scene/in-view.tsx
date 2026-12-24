import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useWindowDimensions, View, type ViewInstance } from "react-native";

type Spy = { watch: (look: () => void) => () => void; look: () => void };
const ScrollSpy = createContext<Spy | null>(null);

/** À poser autour d'une liste : `look` à appeler quand elle défile. */
export function useScrollSpy(): Spy {
  const watchers = useRef(new Set<() => void>());
  return useMemo(
    () => ({
      watch: (look) => {
        watchers.current.add(look);
        return () => watchers.current.delete(look);
      },
      look: () => watchers.current.forEach((look) => look()),
    }),
    [],
  );
}

export function ScrollSpyProvider({ spy, children }: { spy: Spy; children: ReactNode }) {
  return <ScrollSpy value={spy}>{children}</ScrollSpy>;
}

/**
 * Prévient, une fois, quand le bloc est bien visible à l'écran (F-355) : les coches se tracent et
 * le mètre se déroule quand on y arrive. Hors d'une liste suivie, le bloc est vu tout de suite.
 */
export function InView({ children }: { children: (seen: boolean) => ReactNode }) {
  const spy = use(ScrollSpy);
  const { height } = useWindowDimensions();
  const box = useRef<ViewInstance>(null);
  const [seen, setSeen] = useState(spy === null);
  const look = useCallback(() => {
    box.current?.measureInWindow((_x, y, _w, h) => {
      if (h > 0 && y + Math.min(h * 0.4, 160) < height * 0.86) setSeen(true);
    });
  }, [height]);
  useEffect(() => (seen || !spy ? undefined : spy.watch(look)), [seen, spy, look]);
  return (
    <View ref={box} onLayout={seen ? undefined : look} collapsable={false}>
      {children(seen)}
    </View>
  );
}
