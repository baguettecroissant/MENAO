import { passwordStrength } from "@menao/core";
import { Eye, EyeOff } from "lucide-react-native";
import { useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/** Couleur de la jauge selon le niveau (0 trop court → 4 très solide). */
const LEVEL_COLORS = [
  colors.danger,
  colors.warning,
  colors["primary-strong"],
  colors.success,
  colors.success,
];

/**
 * Mot de passe avec l'œil pour l'afficher (lot 100, F-244) et, à l'inscription, la jauge de
 * solidité dessous (`meter`). La jauge n'empêche rien : seule la longueur minimale est exigée.
 */
export function PasswordField({
  meter = false,
  ...field
}: Omit<ComponentProps<typeof ToolField>, "secureTextEntry" | "trailing"> & { meter?: boolean }) {
  const [visible, setVisible] = useState(false);
  const value = typeof field.value === "string" ? field.value : "";
  const level = passwordStrength(value);
  const Icon = visible ? EyeOff : Eye;
  return (
    <View style={styles.wrap}>
      <ToolField
        {...field}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        trailing={
          <Pressable
            role="button"
            aria-label={visible ? fr.auth.hidePassword : fr.auth.showPassword}
            hitSlop={6}
            onPress={() => setVisible((v) => !v)}
            style={styles.eye}
          >
            <Icon size={20} color={colors["muted-foreground"]} />
          </Pressable>
        }
      />
      {meter && value.length > 0 ? (
        <View
          style={styles.meter}
          accessible
          aria-label={fr.auth.strengthLabel(fr.auth.strength[level] ?? "")}
        >
          {[1, 2, 3, 4].map((step) => (
            <View
              key={step}
              style={[
                styles.segment,
                {
                  backgroundColor: step <= Math.max(level, 1) ? LEVEL_COLORS[level] : colors.border,
                },
              ]}
            />
          ))}
          <Text style={[styles.meterLabel, { color: LEVEL_COLORS[level] }]}>
            {fr.auth.strength[level]}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing(2) },
  eye: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  meter: { flexDirection: "row", alignItems: "center", gap: 5 },
  segment: { flex: 1, height: 5, borderRadius: 3 },
  meterLabel: { marginLeft: spacing(1.5), fontFamily: font.bold, fontSize: 12.5, minWidth: 74 },
});
