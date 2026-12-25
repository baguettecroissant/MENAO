import { formatQuantity, isQuantityFormula, parseQuantity } from "@menao/core";
import { Minus, Plus } from "lucide-react-native";
import { type RefObject, useState } from "react";
import { Pressable, StyleSheet, Text, type TextInputInstance, View } from "react-native";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const { colors, font, radius, spacing } = theme;

/** Touches absentes du pavé de chiffres du téléphone. */
const KEYS = ["×", "+", "−", "÷"] as const;

/**
 * Quantité entre un « − » et un « + » (F-377). On peut aussi y taper un calcul (« 4,2 × 2,5 ») :
 * il devient son résultat en quittant le champ (`parseQuantity` de @menao/core).
 */
export function QuantityStepper({
  label,
  value,
  onChange,
  onFocus,
  onBlur,
  invalid = false,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  invalid?: boolean;
  inputRef?: RefObject<TextInputInstance | null>;
}) {
  const [focused, setFocused] = useState(false);
  const milli = parseQuantity(value);
  const step = (delta: number) => {
    haptic.select();
    onChange(formatQuantity(Math.max(1000, (milli ?? 0) + delta)));
  };
  return (
    <View style={[styles.frame, focused && styles.focused, invalid && styles.invalid]}>
      <StepButton
        icon={Minus}
        label={t.less}
        disabled={milli !== null && milli <= 1000}
        onPress={() => step(-1000)}
      />
      <FramedInput
        inputRef={inputRef}
        aria-label={label}
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        selectTextOnFocus
        maxLength={60}
        onFocus={() => {
          setFocused(true);
          onFocus?.();
        }}
        onBlur={() => {
          setFocused(false);
          if (milli !== null && isQuantityFormula(value)) onChange(formatQuantity(milli));
          onBlur?.();
        }}
        frame={styles.inputFrame}
        style={styles.input}
      />
      <StepButton icon={Plus} label={t.more} onPress={() => step(1000)} />
    </View>
  );
}

function StepButton({
  icon: Icon,
  label,
  disabled = false,
  onPress,
}: {
  icon: typeof Plus;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
    >
      <Icon size={18} color={disabled ? colors["border-strong"] : colors.foreground} />
    </Pressable>
  );
}

/** Rangée de calcul sous la quantité : quatre touches et le résultat (« = 10,5 m² »). */
export function QuantityKeys({
  value,
  unit,
  onChange,
  inputRef,
}: {
  value: string;
  unit: string;
  onChange: (value: string) => void;
  /** Champ de la quantité : le curseur s'y place après la touche, prêt pour le nombre suivant. */
  inputRef: RefObject<TextInputInstance | null>;
}) {
  const milli = isQuantityFormula(value) ? parseQuantity(value) : null;
  const press = (key: (typeof KEYS)[number]) => {
    // Deux touches de suite : la seconde remplace la première, comme sur une calculatrice.
    const before = value.replace(/[\s×+−÷]+$/, "");
    if (!before) return;
    const next = `${before} ${key} `;
    haptic.select();
    onChange(next);
    // Une quantité sélectionnée d'un toucher laisserait sinon le curseur avant la touche.
    requestAnimationFrame(() => inputRef.current?.setSelection(next.length, next.length));
  };
  return (
    <View style={styles.keys}>
      {KEYS.map((key) => (
        <Pressable
          key={key}
          role="button"
          aria-label={t.keys[key]}
          onPress={() => press(key)}
          style={({ pressed }) => [styles.key, pressed && styles.pressed]}
        >
          <Text style={styles.keyText}>{key}</Text>
        </Pressable>
      ))}
      {milli === null ? null : (
        <Text style={styles.result} aria-live="polite" numberOfLines={1}>
          = {formatQuantity(milli)} {unit}
        </Text>
      )}
    </View>
  );
}

/** Montant ou taux : le chiffre à droite, son unité au bout. */
export function AmountInput({
  label,
  value,
  onChange,
  onFocus,
  onBlur,
  invalid = false,
  inputRef,
  suffix = "€",
  placeholder = "0,00",
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  invalid?: boolean;
  inputRef?: RefObject<TextInputInstance | null>;
  suffix?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.frame,
        styles.amountFrame,
        focused && styles.focused,
        invalid && styles.invalid,
      ]}
    >
      <FramedInput
        inputRef={inputRef}
        aria-label={label}
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        selectTextOnFocus
        placeholder={placeholder}
        placeholderTextColor={colors["subtle-foreground"]}
        maxLength={14}
        autoFocus={autoFocus}
        onFocus={() => {
          setFocused(true);
          onFocus?.();
        }}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        frame={styles.inputFrame}
        style={[styles.input, styles.amount]}
      />
      <Text style={styles.suffix}>{suffix}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  focused: { borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  step: {
    width: 44,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.input,
  },
  pressed: { backgroundColor: colors["primary-soft"] },
  inputFrame: { flex: 1, minWidth: 0 },
  input: {
    height: 48,
    padding: 0,
    textAlign: "center",
    fontFamily: font.semibold,
    fontSize: 17,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  amountFrame: { paddingRight: spacing(3) },
  amount: { paddingLeft: spacing(3), paddingRight: spacing(1.5), textAlign: "right" },
  suffix: { fontFamily: font.medium, fontSize: 16, color: colors["muted-foreground"] },
  keys: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  key: {
    width: 48,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.chip,
    backgroundColor: colors["primary-softer"],
  },
  keyText: { fontFamily: font.semibold, fontSize: 18, color: colors["primary-strong"] },
  result: {
    flexShrink: 1,
    marginLeft: spacing(1),
    fontFamily: font.semibold,
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
});
