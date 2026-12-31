import { useNavigation } from "expo-router";
import { useEffect } from "react";

/**
 * Depuis iOS 26, le geste « retour » part de n'importe où sur l'écran et prend le doigt à un
 * curseur que l'on tire vers la droite (F-491). Tant qu'un curseur est à l'écran, « retour » ne
 * part plus que du bord gauche, comme sur les iPhone d'avant.
 */
export function useEdgeBack() {
  const navigation = useNavigation();
  useEffect(() => {
    navigation.setOptions({ fullScreenGestureEnabled: false });
    return () => navigation.setOptions({ fullScreenGestureEnabled: undefined });
  }, [navigation]);
}
