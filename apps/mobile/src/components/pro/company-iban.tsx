import { formatIban, ibanSchema } from "@menao/validation";
import { Landmark } from "lucide-react-native";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { supabase } from "@/lib/supabase";
import { useFocusData } from "@/lib/use-focus-data";
import { TextField } from "@/ui";
import { theme } from "@/ui/theme";
import { toast } from "@/ui/toast";

const t = fr.proCompanyPage.money;
const { colors, font, spacing } = theme;

/** IBAN du responsable (RLS : lui seul le lit), null sans IBAN. */
async function loadIban(): Promise<string | null> {
  const { data } = await supabase.from("artisan_bank_details").select("iban").maybeSingle();
  return data?.iban ?? null;
}

/**
 * IBAN facultatif dans « Être payé » (F-298, lot 113, ADR 0491), comme sur le site : affiché sur
 * les liens de paiement et imprimé sur les factures à régler. Responsable de l'entreprise seul.
 */
export function CompanyIban({ example }: { example: boolean }) {
  const [iban, reload] = useFocusData(loadIban, undefined, "entreprise:iban");
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const open = useCallback(() => {
    setValue(iban ? formatIban(iban) : "");
    setError(undefined);
    setEditing(true);
  }, [iban]);
  const save = async () => {
    const parsed = ibanSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    const { error: rpcError } = await supabase.rpc("artisan_set_iban", {
      p_iban: parsed.data ?? "",
    });
    setSaving(false);
    if (rpcError) {
      setError(
        rpcError.code === "22023" || rpcError.code === "42501"
          ? rpcError.message
          : fr.errors.generic,
      );
      return;
    }
    setEditing(false);
    toast.success(parsed.data ? t.ibanSaved : t.ibanRemoved);
    void reload();
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.tile}>
          <Landmark size={18} color={colors.label} />
        </View>
        <View style={styles.text}>
          <Text style={styles.label}>{t.iban}</Text>
          <Text style={iban ? styles.value : styles.hint}>
            {iban ? formatIban(iban) : t.ibanHint}
          </Text>
        </View>
      </View>
      {editing ? (
        <View style={styles.form}>
          <TextField
            label={t.ibanLabel}
            value={value}
            onChangeText={setValue}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="FR76 …"
            error={error}
            hint={t.ibanEmptyHint}
          />
          <View style={styles.actions}>
            <FicheButton label={t.ibanSave} onPress={() => void save()} loading={saving} />
            <FicheButton
              label={t.ibanCancel}
              variant="secondary"
              onPress={() => setEditing(false)}
            />
          </View>
        </View>
      ) : iban !== undefined ? (
        <ExampleLock locked={example}>
          <FicheButton label={iban ? t.ibanEdit : t.ibanAdd} variant="secondary" onPress={open} />
        </ExampleLock>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing(2.5), paddingTop: spacing(2) },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  value: { fontFamily: font.regular, fontSize: 13, color: colors.label, letterSpacing: 0.3 },
  hint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  form: { gap: spacing(2) },
  actions: { flexDirection: "row", gap: spacing(2) },
});
