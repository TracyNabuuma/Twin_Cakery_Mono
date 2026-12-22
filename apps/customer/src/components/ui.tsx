import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { CakeSliceImage } from './CakeSliceImage';

type BtnVariant = 'primary' | 'strong' | 'outline' | 'ghost' | 'danger';

export function Btn({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
  small,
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
  const bg =
    variant === 'primary' ? theme.primary :
    variant === 'strong' ? theme.strong :
    variant === 'danger' ? theme.danger : 'transparent';
  const fg =
    variant === 'primary' ? theme.onPrimary :
    variant === 'strong' ? theme.onStrong :
    variant === 'danger' ? '#FFFFFF' :
    variant === 'outline' ? theme.accentText : theme.accentText;
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: bg, opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'outline' && { borderWidth: 1.5, borderColor: theme.primary },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.btnText, small && { fontSize: 14 }, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, style]}>{children}</View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? theme.primary : theme.surface,
          borderColor: selected ? theme.primary : theme.border,
        },
      ]}
    >
      <Text style={{ color: selected ? theme.onPrimary : theme.text, fontWeight: '600', fontSize: 13 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
}) {
  const { theme } = useTheme();
  return (
    <View style={[styles.stepper, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <Pressable onPress={() => onChange(Math.max(min, value - 1))} style={styles.stepBtn} hitSlop={8}>
        <Text style={[styles.stepText, { color: theme.accentText }]}>−</Text>
      </Pressable>
      <Text style={[styles.stepValue, { color: theme.text }]}>{value}</Text>
      <Pressable onPress={() => onChange(value + 1)} style={styles.stepBtn} hitSlop={8}>
        <Text style={[styles.stepText, { color: theme.accentText }]}>+</Text>
      </Pressable>
    </View>
  );
}

export function Field({
  label,
  error,
  hint,
  ...props
}: TextInputProps & { label?: string; error?: string; hint?: string }) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={[styles.label, { color: theme.textMuted }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={theme.textMuted}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            backgroundColor: theme.surface,
            borderColor: error ? theme.danger : focused ? theme.primary : theme.border,
            color: theme.text,
          },
          props.style,
        ]}
      />
      {error ? <Text style={{ color: theme.danger, fontSize: 12 }}>{error}</Text> : null}
      {hint && !error ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

export function ToggleRow({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      style={[styles.toggleRow, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontWeight: '600', fontSize: 15 }}>{title}</Text>
        {subtitle ? <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{subtitle}</Text> : null}
      </View>
      <View
        style={[
          styles.track,
          { backgroundColor: value ? theme.primary : theme.border },
        ]}
      >
        <View style={[styles.thumb, { transform: [{ translateX: value ? 20 : 2 }], backgroundColor: value ? theme.onPrimary : theme.surface }]} />
      </View>
    </Pressable>
  );
}

export function EmptyState({ title, body, actionLabel, onAction }: { title: string; body: string; actionLabel?: string; onAction?: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 10 }}>
      <View style={[styles.emptyMark, { backgroundColor: theme.header }]}>
        <CakeSliceImage />
      </View>
      <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: theme.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20 }}>{body}</Text>
      {actionLabel && onAction ? <Btn label={actionLabel} onPress={onAction} style={{ marginTop: 8, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

export function Toast({ message, tone = 'success' }: { message: string; tone?: 'success' | 'danger' }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.toast, { backgroundColor: tone === 'success' ? theme.success : theme.danger }]}>
      <Text style={{ color: '#FFFFFF', fontWeight: '600', textAlign: 'center' }}>{message}</Text>
    </View>
  );
}

export function SectionTitle({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
      <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction}>
          <Text style={{ color: theme.accentText, fontWeight: '600' }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export { CakeSliceImage };

export function ProductImage({ image, label, height = 110, rounded = 16 }: { image?: string | null; label: string; height?: number; rounded?: number }) {
  const { theme } = useTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [image]);
  if (!image || failed) {
    return (
      <View style={{ height, borderRadius: rounded, overflow: 'hidden', borderWidth: 1, borderColor: theme.border, backgroundColor: theme.header, alignItems: 'center', justifyContent: 'center' }}>
        <Image source={require('../../assets/images/logo.jpg')} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
      </View>
    );
  }
  return (
    <View
      style={{
        height,
        borderRadius: rounded,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.header,
      }}
    >
      <Image source={{ uri: image }} style={{ width: '100%', height: '100%' }} resizeMode="cover" onError={() => setFailed(true)} />
    </View>
  );
}

export function PlaceholderImage({ label, height = 120, rounded = 16 }: { label: string; height?: number; rounded?: number }) {
  const { theme, name } = useTheme();
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <View
      style={{
        height,
        borderRadius: rounded,
        backgroundColor: name === 'dark' ? theme.header : theme.header,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: theme.border,
      }}
    >
      <Text style={{ fontSize: Math.min(28, height / 3), fontWeight: '800', color: theme.accentText }}>{initials || 'TC'}</Text>
      <Text style={{ fontSize: 10, color: theme.textMuted, marginTop: 2 }}>Twin Cakery</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { height: 54, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  btnSmall: { height: 40, paddingHorizontal: 16 },
  btnText: { fontSize: 16, fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: 1 },
  stepBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, fontWeight: '700' },
  stepValue: { minWidth: 24, textAlign: 'center', fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  track: { width: 46, height: 26, borderRadius: 999, justifyContent: 'center' },
  thumb: { width: 22, height: 22, borderRadius: 999 },
  emptyMark: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  toast: { borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18, alignSelf: 'center' },
});
