import { View, type ViewProps } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useEdgeBack } from "@/lib/use-edge-back";

export type DragPoint = { x: number; y: number };

/**
 * Zone que l'on tire du doigt : curseur, graphique, signature (F-491). Le geste est
 * natif, et « retour » ne le lui prend plus en route.
 *
 * `side` : de côté seulement, la page continue de défiler si le doigt monte ou descend. Sans lui,
 * le doigt est suivi dans tous les sens dès qu'il se pose. Toucher sans tirer : `onDragStart` seul.
 * Positions relatives à la zone.
 */
export function DragSurface({
  onDragStart,
  onDrag,
  onDragEnd,
  side = false,
  ...view
}: ViewProps & {
  onDragStart: (point: DragPoint) => void;
  onDrag: (point: DragPoint) => void;
  onDragEnd?: () => void;
  side?: boolean;
}) {
  useEdgeBack();

  const pan = Gesture.Pan()
    .runOnJS(true)
    .maxPointers(1)
    .onUpdate(({ x, y }) => onDrag({ x, y }));
  const gesture = side
    ? Gesture.Race(
        pan
          .activeOffsetX([-3, 3])
          .failOffsetY([-12, 12])
          .onStart(({ x, y }) => onDragStart({ x, y }))
          .onEnd(() => onDragEnd?.()),
        Gesture.Tap()
          .runOnJS(true)
          .onEnd(({ x, y }) => onDragStart({ x, y })),
      )
    : // Dès que le doigt se pose : le début d'une signature compte.
      pan
        .minDistance(0)
        .onBegin(({ x, y }) => onDragStart({ x, y }))
        .onFinalize(() => onDragEnd?.());

  return (
    <GestureDetector gesture={gesture}>
      <View {...view} />
    </GestureDetector>
  );
}
