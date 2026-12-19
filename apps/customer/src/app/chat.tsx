import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { ChatMessage } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn } from '@/components/ui';
import { useSession } from '@/store/session';

export default function ChatScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ orderId?: string; orderNumber?: string }>();
  const session = useSession((s) => s.session);
  const status = useSession((s) => s.status);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const customerId = session?.user.id ?? null;
  const name = session ? `${session.user.firstName} ${session.user.lastName}`.trim() || 'Customer' : 'Customer';

  const load = useCallback(async () => {
    if (!customerId) return;
    const thread = await api.chat.start(customerId, name, params.orderId ?? null);
    setThreadId(thread.id);
    const list = await api.chat.messages(thread.id);
    setMessages(list);
  }, [customerId, name, params.orderId]);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => {
        if (threadId) api.chat.messages(threadId).then(setMessages);
      }, 3000);
      return () => clearInterval(timer);
    }, [load, threadId]),
  );

  if (!customerId || status === 'unauthenticated') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Chat with us" />
        <View style={{ padding: 24, alignItems: 'center', gap: 12 }}>
          <Text style={{ color: theme.textMuted, textAlign: 'center' }}>
            Sign in to chat with our team about your orders.
          </Text>
          <Btn label="Sign in" onPress={() => router.push('/phone')} />
        </View>
      </View>
    );
  }

  const send = async () => {
    const body = draft.trim();
    if (!body || !threadId) return;
    setSending(true);
    setDraft('');
    try {
      await api.chat.send(threadId, 'customer', name, body);
      setMessages(await api.chat.messages(threadId));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={params.orderNumber ? `Chat · ${params.orderNumber}` : 'Chat with us'} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      
        refreshControl={refreshControl}
      >
        {messages.length === 0 ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 24 }}>
            Say hello! Ask about an order, a custom cake or delivery.
          </Text>
        ) : (
          messages.map((message) => {
            const mine = message.sender === 'customer';
            return (
              <View
                key={message.id}
                style={[
                  styles.bubble,
                  { alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? theme.primary : theme.surface, borderColor: theme.border },
                ]}
              >
                {!mine ? <Text style={{ color: theme.accentText, fontSize: 11, fontWeight: '700' }}>Twin Cakery · {message.senderName}</Text> : null}
                <Text style={{ color: mine ? theme.onPrimary : theme.text, marginTop: 2 }}>{message.body}</Text>
                <Text style={{ color: mine ? theme.onPrimary : theme.textMuted, fontSize: 10, marginTop: 4, opacity: 0.7 }}>
                  {new Date(message.createdAt).toLocaleTimeString('en-UG', { hour: 'numeric', minute: '2-digit' })}
                </Text>
              </View>
            );
          })
        )}
      </ScrollView>
      <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + 8 }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Type a message…"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]}
          multiline
        />
        <Pressable disabled={sending || !draft.trim()} onPress={send} style={[styles.sendBtn, { backgroundColor: theme.primary, opacity: draft.trim() ? 1 : 0.5 }]}>
          <Text style={{ color: theme.onPrimary, fontWeight: '800' }}>Send</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '82%', borderRadius: 16, padding: 12, borderWidth: 1 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1 },
  input: { flex: 1, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 110 },
  sendBtn: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 12 },
});
