import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { ChatMessage, ChatThread } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

export default function ChatThreadScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; name?: string; threadId?: string; orderId?: string }>();
  const staff = useStaffAuth((s) => s.staff);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const load = useCallback(async () => {
    if (!staff || !can(staff, 'chat.use')) return;
    const threads = await api.ops.staffChatThreads(staff);
    const match = (params.threadId ? threads.find((t) => t.id === params.threadId) : undefined) ?? threads.find((t) => t.customerId === params.id);
    let thread: ChatThread | null = match ?? null;
    if (!thread) thread = await api.chat.start(String(params.id), params.name ?? 'Customer', params.orderId ?? null);
    const list = await api.chat.messages(thread.id);
    setMessages(list);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 60);
  }, [params.id, params.name, params.orderId, params.threadId, staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const send = async () => {
    if (!staff || !draft.trim()) return;
    setSending(true);
    setError('');
    try {
      const thread = (await api.ops.staffChatThreads(staff)).find((t) => t.customerId === String(params.id));
      let threadId = thread?.id ?? params.threadId;
      if (!threadId) {
        threadId = (await api.chat.start(String(params.id), params.name ?? 'Customer', params.orderId ?? null)).id;
      }
      await api.chat.send(threadId, 'staff', staff.name, draft.trim());
      setDraft('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message not sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={params.name ?? 'Chat'} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      
        refreshControl={refreshControl}
      >
        {messages.length === 0 ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 30 }}>No messages yet. Say hello with an update on their order.</Text>
        ) : (
          messages.map((msg) => {
            const mine = msg.sender === 'staff';
            return (
              <View key={msg.id} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
                <View
                  style={{
                    maxWidth: '82%',
                    borderRadius: 16,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    backgroundColor: mine ? theme.strong : theme.surface,
                    borderWidth: mine ? 0 : 1,
                    borderColor: theme.border,
                  }}
                >
                  <Text style={{ color: mine ? theme.onStrong : theme.text, fontSize: 14 }}>{msg.body}</Text>
                  <Text style={{ color: mine ? theme.onStrong : theme.textMuted, opacity: 0.7, fontSize: 10, marginTop: 4 }}>
                    {mine ? 'You' : msg.senderName} · {new Date(msg.createdAt).toLocaleTimeString('en-UG', { hour: 'numeric', minute: '2-digit' })}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
      {error ? <Text style={{ color: theme.danger, paddingHorizontal: 16, paddingBottom: 4 }}>{error}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.surface, alignItems: 'center' }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Reply to customer…"
          placeholderTextColor={theme.textMuted}
          style={{ flex: 1, borderWidth: 1.5, borderColor: theme.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, color: theme.text, backgroundColor: theme.bg }}
          multiline
          onSubmitEditing={send}
        />
        <Btn label="Send" small loading={sending} onPress={send} disabled={!draft.trim()} />
      </View>
    </KeyboardAvoidingView>
  );
}

