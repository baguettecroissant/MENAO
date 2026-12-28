import { formatIban, ibanSchema } from "@menao/validation";
import { Landmark } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { FoldLine } from "@/components/pro/fold";
import { fr } from "@/i18n/fr";
import { supabase } from "@/lib/supabase";
import { TextField } from "@/ui";
import { theme } from "@/ui/theme";
import { toast } from "@/ui/toast";

const t = fr.proCompanyPage.money;
const { colors, font, spacing } = theme;

/**
 * IBAN facultatif dans « Être payé » (F-298, lot 113, ADR 0491), comme sur le site : une ligne et
 * son bouton, le champ sur place. Affiché sur les liens de paiement et imprimé sur les factures à
 * régler. Responsable de l'entreprise seul.
 */
export function CompanyIban({
  iban,
  onSaved,
}: {
  iban: string | null;
  onSaved: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const open = () => {
    setValue(iban ? formatIban(iban) : "");
    setError(undefined);
    setEditing(true);
  };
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
    if (rpcError) {
      setSaving(false);
      setError(
        rpcError.code === "22023" || rpcError.code === "42501"
          ? rpcError.message
          : fr.errors.generic,
      );
      return;
    }
    await onSaved();
    setSaving(false);
    setEditing(false);
    toast.success(parsed.data ? t.ibanSaved : t.ibanRemoved);
  };
  return (
    <FoldLine
      icon={Landmark}
      title={t.iban}
      detail={iban ? formatIban(iban) : t.ibanMissing}
      trailing={
        editing ? null : (
          <FicheButton label={iban ? t.ibanEdit : t.ibanAdd} variant="secondary" onPress={open} />
        )
      }
    >
      {editing ? (
        <View style={styles.form}>
          <Text style={styles.hint}>{t.ibanHint}</Text>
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
      ) : null}
    </FoldLine>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing(3), paddingHorizontal: spacing(4), paddingBottom: spacing(5) },
  hint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  actions: { flexDirection: "row", gap: spacing(2) },
});
