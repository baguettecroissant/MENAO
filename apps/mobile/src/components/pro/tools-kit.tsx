import { progressRatio } from "@menao/core";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Check, ChevronDown, type LucideIcon } from "lucide-react-native";
import { useState, type ReactNode, type Ref } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
  type TextInputInstance,
} from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { fr } from "@/i18n/fr";
import { fromIsoDate, toIsoDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { FramedInput } from "@/ui/framed-input";
import { useInk } from "@/ui/ink";
import { useErrorReveal } from "@/ui/reveal";
import { theme } from "@/ui/theme";
import { TAG_TONES, type FicheTone } from "./fiche-kit";

const t = fr.proTools;
const { colors, font, radius, spacing } = theme;

/**
 * Briques des outils de l'artisan (refonte « Nette », lot 8), d'après les maquettes validées
 * (« DepenseApp », « AideApp », versions ordinateur transposées) : champs arrondis en 16 points
 * (pas de zoom sur iPhone), listes de choix dans une feuille, interrupteurs en carte, choix en
 * deux cartes, barres de progression, carrés d'icône et cases bleu nuit.
 */

/** Libellé, champ arrondi et aide ou erreur dessous. */
function FieldFrame({
  label,
  labelRight,
  labelHidden = false,
  hint,
  error,
  style,
  children,
}: {
  label: string;
  labelRight?: ReactNode;
  /** Libellé lu par les lecteurs d'écran, mais pas montré (place comptée dans une feuille). */
  labelHidden?: boolean;
  hint?: string;
  error?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const box = useErrorReveal(error);
  return (
    <View ref={box} style={[styles.field, style]}>
      {labelHidden ? null : labelRight ? (
        <View style={styles.labelRow}>
          <Text style={[styles.label, styles.labelGrow]}>{label}</Text>
          {labelRight}
        </View>
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
      {children}
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Champ de saisie des maquettes : 48 px, coins de 12 px, texte en 16 points. */
export function ToolField({
  label,
  labelHidden,
  labelRight,
  hint,
  error,
  style,
  trailing,
  tall = false,
  onFocus,
  onBlur,
  ...input
}: TextInputProps & {
  label: string;
  /** Le titre juste au-dessus dit déjà le libellé. */
  labelHidden?: boolean;
  /** Lien aligné à droite du libellé (« Mot de passe oublié ? » : refonte « Nette », lot 13). */
  labelRight?: ReactNode;
  hint?: string;
  error?: string;
  /** Bloc du champ (largeur partagée dans une rangée). */
  style?: StyleProp<ViewStyle>;
  /** Bouton dans le champ, à droite (œil du mot de passe, F-244). */
  trailing?: ReactNode;
  /** Un long texte : le champ s'ouvre déjà grand. */
  tall?: boolean;
  inputRef?: Ref<TextInputInstance>;
}) {
  const [focused, setFocused] = useState(false);
  const field = (
    <FramedInput
      aria-label={label}
      accessibilityHint={error ?? hint}
      placeholderTextColor={colors["subtle-foreground"]}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      frame={[styles.frame, focused && styles.focused, error ? styles.invalid : null]}
      style={[
        styles.input,
        input.multiline && styles.multiline,
        tall && styles.tall,
        trailing ? styles.withTrailing : null,
      ]}
      {...input}
    />
  );
  return (
    <FieldFrame
      label={label}
      labelRight={labelRight}
      labelHidden={labelHidden}
      hint={hint}
      error={error}
      style={style}
    >
      {trailing ? (
        <View>
          {field}
          <View style={styles.trailing}>{trailing}</View>
        </View>
      ) : (
        field
      )}
    </FieldFrame>
  );
}

/** Deux champs côte à côte, à parts égales. */
export function FieldPair({ children }: { children: ReactNode }) {
  return <View style={styles.pair}>{children}</View>;
}

/** Champ qui ouvre une liste de choix dans une feuille du bas (chantier, catégorie, type). */
export function SelectField<V extends string>({
  label,
  labelHidden,
  value,
  options,
  onChange,
  hint,
  error,
  style,
  initiallyOpen = false,
}: {
  label: string;
  labelHidden?: boolean;
  value: V;
  /** `group` : intertitre au-dessus de sa première option (familles d'ouvrages par métier). */
  options: readonly { value: V; label: string; group?: string }[];
  onChange: (value: V) => void;
  hint?: string;
  error?: string;
  style?: StyleProp<ViewStyle>;
  /** La liste s'ouvre dès l'affichage du champ (« Changer » du chantier proposé, F-301). */
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const selected = options.find((o) => o.value === value);
  const current = [selected?.label, selected?.group].filter(Boolean).join(" · ");
  return (
    <FieldFrame label={label} labelHidden={labelHidden} hint={hint} error={error} style={style}>
      <Pressable
        role="button"
        aria-label={t.selectLabel(label, current)}
        aria-haspopup="dialog"
        onPress={() => {
          haptic.select();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.frame,
          styles.framed,
          styles.select,
          error ? styles.invalid : null,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.selectText} numberOfLines={1}>
          {current}
        </Text>
        <ChevronDown size={18} color={colors["muted-foreground"]} />
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label} closeLabel={t.close}>
        {/* Longue liste (familles d'ouvrages) : elle défile dans la feuille. */}
        <ScrollView role="radiogroup" aria-label={label} style={styles.options}>
          {options.map((option, i) => {
            const on = option.value === value;
            const heading = option.group !== options[i - 1]?.group ? option.group : undefined;
            const row = (
              <Pressable
                key={option.value}
                role="radio"
                aria-checked={on}
                aria-label={option.label}
                onPress={() => {
                  haptic.select();
                  onChange(option.value);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.option,
                  i > 0 && !heading && styles.optionBorder,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.optionText, on && styles.optionOn]}>{option.label}</Text>
                {on ? <Check size={18} color={colors["primary-strong"]} strokeWidth={2.6} /> : null}
              </Pressable>
            );
            return heading ? (
              <View key={option.value}>
                <Text role="heading" style={styles.optionGroup}>
                  {heading}
                </Text>
                {row}
              </View>
            ) : (
              row
            );
          })}
        </ScrollView>
      </BottomSheet>
    </FieldFrame>
  );
}

/**
 * Date dans un champ des maquettes : calendrier compact sur iPhone, boîte de dialogue sur
 * Android, saisie AAAA-MM-JJ dans la version web.
 */
export function DateField({
  label,
  date,
  minDate,
  maxDate,
  onDate,
  labelHidden,
  error,
  style,
}: {
  label: string;
  /** Le titre juste au-dessus dit déjà le libellé. */
  labelHidden?: boolean;
  /** AAAA-MM-JJ, ou vide. */
  date: string;
  minDate: string;
  maxDate?: string;
  onDate: (date: string) => void;
  error?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === "web") {
    return (
      <ToolField
        label={label}
        labelHidden={labelHidden}
        value={date}
        onChangeText={onDate}
        placeholder={t.datePlaceholder}
        maxLength={10}
        error={error}
        style={style}
      />
    );
  }
  const value = fromIsoDate(date || minDate);
  return (
    <FieldFrame label={label} labelHidden={labelHidden} error={error} style={style}>
      {Platform.OS === "ios" ? (
        <View
          accessible
          accessibilityLabel={label}
          style={[styles.frame, styles.framed, styles.dateBox]}
        >
          <DateTimePicker
            value={value}
            mode="date"
            display="compact"
            minimumDate={fromIsoDate(minDate)}
            maximumDate={maxDate ? fromIsoDate(maxDate) : undefined}
            locale="fr-FR"
            accentColor={colors.primary}
            onChange={(event, picked) => {
              if (event.type === "set" && picked) onDate(toIsoDate(picked));
            }}
          />
        </View>
      ) : (
        <>
          <Pressable
            role="button"
            aria-label={date ? t.selectLabel(label, formatDay(date)) : label}
            onPress={() => setOpen(true)}
            style={[styles.frame, styles.framed, styles.select, error ? styles.invalid : null]}
          >
            <Text style={styles.selectText} numberOfLines={1}>
              {date ? formatDay(date) : t.pickDate}
            </Text>
          </Pressable>
          {open ? (
            <DateTimePicker
              value={value}
              mode="date"
              display="default"
              minimumDate={fromIsoDate(minDate)}
              maximumDate={maxDate ? fromIsoDate(maxDate) : undefined}
              onChange={(event, picked) => {
                setOpen(false);
                if (event.type === "set" && picked) onDate(toIsoDate(picked));
              }}
            />
          ) : null}
        </>
      )}
    </FieldFrame>
  );
}

/**
 * Interrupteur en carte (« Déjà payée », « Envoyer automatiquement ») : intitulé, aide dessous et
 * interrupteur vert à droite ; `children` s'affiche dans la carte, sous la rangée. `soft` : fond
 * crème sans bordure, dans une carte blanche.
 */
export function SwitchCard({
  label,
  hint,
  value,
  onChange,
  soft = false,
  children,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  soft?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.switchCard, soft && styles.switchSoft]}>
      <View style={styles.switchRow}>
        <View style={styles.switchTexts}>
          <Text style={styles.switchLabel}>{label}</Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
        <ToolSwitch label={label} value={value} onChange={onChange} />
      </View>
      {children}
    </View>
  );
}

/** Interrupteur vert des maquettes. */
export function ToolSwitch({
  label,
  value,
  onChange,
  disabled = false,
  tone = "success",
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** « primary » : bleu, dans « Mes disponibilités » comme sur le site. */
  tone?: "success" | "primary";
}) {
  return (
    <Switch
      // Nom lu par VoiceOver : `aria-label` seul n'atteint pas l'interrupteur d'iOS.
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        haptic.select();
        onChange(next);
      }}
      trackColor={{ true: colors[tone], false: colors["border-strong"] }}
      thumbColor={colors.surface}
      // iOS le colle en haut de sa rangée : au milieu, à côté de son libellé.
      style={styles.switch}
      // Version web : même pastille blanche, piste verte.
      {...(Platform.OS === "web" ? { activeThumbColor: colors.surface } : null)}
    />
  );
}

/** Choix en cartes côte à côte (rythme, rôle) : la carte choisie bordée de bleu nuit. */
export function ChoiceCards<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: V; label: string; detail?: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  const ink = useInk();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View role="radiogroup" aria-label={label} style={styles.choices}>
        {options.map((option) => {
          const on = option.value === value;
          return (
            <Pressable
              key={option.value}
              role="radio"
              aria-checked={on}
              aria-label={option.detail ? `${option.label}, ${option.detail}` : option.label}
              onPress={() => {
                if (!on) haptic.select();
                onChange(option.value);
              }}
              style={({ pressed }) => [
                styles.choice,
                on && [styles.choiceOn, { borderColor: ink }],
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.choiceLabel}>{option.label}</Text>
              {option.detail ? <Text style={styles.hint}>{option.detail}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Barre de progression : `value` sur `target`, remplie en bleu (ou `color`). */
export function ProgressBar({
  value,
  target,
  label,
  color = colors.primary,
  track = colors.border,
  height = 8,
}: {
  value: number;
  target: number;
  /** Nom lu par les lecteurs d'écran. */
  label: string;
  color?: string;
  track?: string;
  height?: number;
}) {
  const ratio = progressRatio(value, target);
  return (
    <View
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={Math.min(value, target)}
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: track }]}
    >
      <View
        style={{
          width: `${ratio * 100}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/** Carré d'icône sur fond coloré (en-tête de l'assistant, absences, envois). */
export function IconSquare({
  icon: Icon,
  tone = "primary",
  size = 40,
  white = false,
}: {
  icon: LucideIcon;
  tone?: FicheTone;
  size?: number;
  /** Fond blanc (carte de statut colorée). */
  white?: boolean;
}) {
  const c = TAG_TONES[tone];
  return (
    <View
      style={[
        styles.square,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: white ? colors.surface : c.bg,
        },
      ]}
    >
      <Icon size={Math.round(size * 0.48)} color={c.fg} />
    </View>
  );
}

/**
 * Case bleu nuit des maquettes (charte, éléments à envoyer) : `label` est lu par les lecteurs
 * d'écran et affiché, sauf si `children` le remplace (règle de la charte).
 */
export function CheckRow({
  label,
  checked,
  onChange,
  error,
  children,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Erreur sous la case (conditions à accepter : refonte « Nette », lot 13). */
  error?: string;
  children?: ReactNode;
}) {
  const ink = useInk();
  const row = (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onPress={() => {
        haptic.select();
        onChange(!checked);
      }}
      style={({ pressed }) => [styles.check, pressed && styles.pressed]}
    >
      <View style={[styles.box, checked && { borderColor: ink, backgroundColor: ink }]}>
        {checked ? <Check size={14} color={colors["primary-foreground"]} strokeWidth={3} /> : null}
      </View>
      <View style={styles.checkBody}>
        {children ?? <Text style={styles.checkLabel}>{label}</Text>}
      </View>
    </Pressable>
  );
  if (!error) return row;
  return (
    <View>
      {row}
      <Text style={styles.error}>{error}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { alignSelf: "center" },
  field: { gap: spacing(1.5) },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  labelRow: { flexDirection: "row", alignItems: "baseline", gap: spacing(3) },
  labelGrow: { flex: 1 },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  error: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.danger },
  frame: {
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  // Liste de choix et date : même cadre, contenu sur une ligne.
  framed: { minHeight: 48, paddingHorizontal: 14 },
  // 48 points avec le contour du cadre.
  input: {
    minHeight: 46,
    paddingHorizontal: 14,
    // Android : sans marge verticale précisée, il remplace aussi celles des côtés par les siennes.
    paddingVertical: 0,
    fontFamily: font.regular,
    // 16 points au moins : pas de zoom automatique sur iPhone (version web).
    fontSize: 16,
    color: colors.foreground,
  },
  withTrailing: { paddingRight: 52 },
  trailing: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  multiline: {
    minHeight: 108,
    paddingTop: spacing(3),
    paddingBottom: spacing(3),
    textAlignVertical: "top",
  },
  tall: { minHeight: 240 },
  focused: { borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  pair: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  // Cartes de choix de même hauteur.
  choices: { flexDirection: "row", gap: spacing(2.5) },
  select: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  selectText: { flex: 1, fontFamily: font.regular, fontSize: 16, color: colors.foreground },
  dateBox: { justifyContent: "center", alignItems: "flex-start", paddingHorizontal: spacing(1) },
  pressed: { opacity: 0.7 },
  options: { flexGrow: 0, flexShrink: 1 },
  optionGroup: {
    paddingTop: spacing(4),
    paddingBottom: spacing(1),
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 52,
    paddingVertical: spacing(2),
  },
  optionBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  optionText: { flex: 1, fontFamily: font.regular, fontSize: 16, color: colors.foreground },
  optionOn: { fontFamily: font.semibold, color: colors["primary-strong"] },
  switchCard: {
    gap: spacing(3),
    paddingVertical: 14,
    paddingHorizontal: spacing(4),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  switchSoft: { borderWidth: 0, backgroundColor: colors.background, paddingHorizontal: 14 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  switchTexts: { flex: 1, gap: 2 },
  switchLabel: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  choice: {
    flex: 1,
    gap: 2,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  // Bordure de 2 px : la marge intérieure perd 1 px, la carte garde sa taille.
  choiceOn: {
    borderWidth: 2,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  choiceLabel: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  track: { overflow: "hidden" },
  square: { alignItems: "center", justifyContent: "center", flexShrink: 0 },
  check: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    minHeight: theme.touchTarget,
    paddingVertical: spacing(2.5),
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBody: { flex: 1, paddingTop: 2 },
  checkLabel: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
});
