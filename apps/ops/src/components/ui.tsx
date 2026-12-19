import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@twin-cakery/theme/native';

type BtnVariant = 'primary' | 'strong' | 'outline' | 'ghost' | 'danger';

export function Btn({
  label, onPress, variant = 'primary', disabled, loading, style, small,
}: {
  label: string;
  onPress?: () => void;
  variant?: BtnVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const { theme } = useTheme();
  const bg = variant === 'primary' ? theme.primary : variant === 'strong' ? theme.strong : variant === 'danger' ? theme.danger : 'transparent';
  const fg = variant === 'primary' ? theme.onPrimary : variant === 'strong' ? theme.onStrong : variant === 'danger' ? '#FFFFFF' : theme.accentText;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: bg, opacity: disabled || loading ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'outline' && { borderWidth: 1.5, borderColor: theme.primary },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.btnText, small && { fontSize: 13 }, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, style]}>{children}</View>;
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.surface, borderColor: selected ? theme.primary : theme.border }]}
    >
      <Text style={{ color: selected ? theme.onPrimary : theme.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label?: string; error?: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600' }}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={theme.textMuted}
        {...props}
        style={[styles.input, { backgroundColor: theme.surface, borderColor: error ? theme.danger : theme.border, color: theme.text }, props.style]}
      />
      {error ? <Text style={{ color: theme.danger, fontSize: 12 }}>{error}</Text> : null}
    </View>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: 28, gap: 8 }}>
      <Text style={{ fontSize: 26 }}>🧁</Text>
      <Text style={{ color: theme.text, fontSize: 17, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: theme.textMuted, fontSize: 13, textAlign: 'center' }}>{body}</Text>
    </View>
  );
}

export function StatusPill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'danger' | 'gold' }) {
  const { theme } = useTheme();
  const bg = tone === 'success' ? theme.success : tone === 'danger' ? theme.danger : tone === 'gold' ? theme.primary : theme.header;
  const fg = tone === 'success' || tone === 'danger' ? '#FFFFFF' : tone === 'gold' ? theme.onPrimary : theme.text;
  return (
    <View style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: bg }}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { height: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  btnSmall: { height: 38, paddingHorizontal: 14 },
  btnText: { fontSize: 15, fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
});
