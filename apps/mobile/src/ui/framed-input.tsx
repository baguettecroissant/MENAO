import type { RefObject } from "react";
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

/**
 * Champ de saisie dans son cadre (F-347). Le contour qui change (champ actif, erreur, note interne)
 * va sur le cadre, jamais sur le champ : sur Android, un champ dont le style change perd ses marges
 * et son texte se colle au bord. `style` ne porte donc que le texte et les marges, toujours les mêmes.
 */
export function FramedInput({
  frame,
  style,
  inputRef,
  ...input
}: TextInputProps & {
  frame: StyleProp<ViewStyle>;
  inputRef?: RefObject<TextInputInstance | null>;
}) {
  return (
    <View style={frame}>
      <TextInput {...input} ref={inputRef} style={[styles.input, style]} />
    </View>
  );
}

// Le contour du navigateur (version web) laisse la place à celui du cadre.
const styles = StyleSheet.create({ input: { outlineWidth: 0 } });
