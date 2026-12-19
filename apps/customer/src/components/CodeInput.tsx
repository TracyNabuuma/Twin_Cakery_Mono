import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '@twin-cakery/theme/native';

export function CodeInput({
  value,
  onChangeText,
  length = 4,
  onComplete,
  error,
}: {
  value: string;
  onChangeText: (text: string) => void;
  length?: number;
  onComplete?: (code: string) => void;
  error?: string;
}) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  return (
    <View>
      <Pressable style={styles.row} onPress={() => inputRef.current?.focus()} accessibilityLabel={`Enter ${length}-digit code`}>
        {Array.from({ length }).map((_, index) => {
          const char = value[index] ?? '';
          const active = focused && value.length === index;
          return (
            <View
              key={index}
              style={[
                styles.box,
                {
                  backgroundColor: theme.surface,
                  borderColor: error ? theme.danger : active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ color: theme.text, fontSize: 28, fontWeight: '700' }}>{char}</Text>
            </View>
          );
        })}
        <TextInput
          ref={inputRef}
          style={styles.hidden}
          value={value}
          onChangeText={(text) => {
            const digits = text.replace(/[^0-9]/g, '').slice(0, length);
            onChangeText(digits);
            if (digits.length === length) onComplete?.(digits);
          }}
          autoFocus
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={length}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          returnKeyType="done"
        />
      </Pressable>
      {error ? <Text style={{ color: theme.danger, textAlign: 'center', marginTop: 10, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, justifyContent: 'center', marginTop: 8, position: 'relative' },
  box: { width: 60, height: 64, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0 },
});
