import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useState } from 'react';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { REWARD_LEVELS, formatUGX, type GiftCard } from '@twin-cakery/domain';
import type { RewardsSummary } from '@twin-cakery/api-client';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, EmptyState } from '@/components/ui';
import { useSession } from '@/store/session';

export default function RewardsTab() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const status = useSession((s) => s.status);
  const refreshProfile = useSession((s) => s.refreshProfile);
  const [summary, setSummary] = useState<RewardsSummary | null>(null);
  const [cards, setCards] = useState<GiftCard[]>([]);
  const [buying, setBuying] = useState<number | null>(null);
  const [notice, setNotice] = useState('');

  const customerId = session?.user.id;

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        if (customerId && customerId !== 'cust-guest') {
          const [s, g] = await Promise.all([api.rewards.summary(customerId), api.rewards.giftCards(customerId)]);
          if (!cancelled) {
            setSummary(s);
            setCards(g);
          }
        } else {
          const g = await api.rewards.giftCards(customerId ?? '');
          if (!cancelled) setCards(g);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [customerId]),
  );

  const buy = async (amount: number) => {
    if (!customerId || customerId === 'cust-guest') {
      router.push('/phone');
      return;
    }
    setBuying(amount);
    setNotice('');
    try {
      const { payment } = await api.rewards.buyGiftCard(customerId, amount, session?.user.phone ?? '');
      for (let i = 0; i < 15; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const polled = await api.payments.poll(payment.id);
        if (polled.status === 'paid') break;
      }
      const g = await api.rewards.giftCards(customerId);
      setCards(g);
      setNotice(`Gift card for ${formatUGX(amount)} is ready to share.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not buy the gift card.');
    } finally {
      setBuying(null);
    }
  };

  const progress = summary && summary.nextLevelPoints
    ? Math.min(1, summary.points / summary.nextLevelPoints)
    : 1;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>Rewards</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30, gap: 14 }} refreshControl={refreshControl}>
        {summary ? (
          <Card>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Your points</Text>
            <Text style={{ color: theme.accentText, fontSize: 40, fontWeight: '800' }}>{summary.points}</Text>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{summary.levelName}</Text>
            {summary.nextLevelName ? (
              <>
                <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
                  <View style={[styles.progressFill, { backgroundColor: theme.primary, width: `${Math.round(progress * 100)}%` }]} />
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                  {summary.nextLevelPoints ? summary.nextLevelPoints - summary.points : 0} points to {summary.nextLevelName}
                </Text>
              </>
            ) : (
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>You are at the top level. Thank you for being a Twin VIP!</Text>
            )}
            <View style={{ marginTop: 10, gap: 4 }}>
              {summary.benefits.map((benefit) => (
                <Text key={benefit} style={{ color: theme.textMuted, fontSize: 13 }}>• {benefit}</Text>
              ))}
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 8 }}>
              Earn 1 point per UGX 1,000 paid · 100 points = UGX 5,000 off
            </Text>
          </Card>
        ) : (
          <Card>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Join Twin Cakery Rewards</Text>
            <Text style={{ color: theme.textMuted, marginTop: 4, marginBottom: 10 }}>
              {status === 'guest' ? 'Sign in to start collecting points on every order.' : 'Your points will appear here after your first paid order.'}
            </Text>
            {status === 'guest' ? <Btn label="Sign in" onPress={() => router.push('/phone')} /> : null}
          </Card>
        )}

        <Card>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, marginBottom: 8 }}>Levels</Text>
          {REWARD_LEVELS.map((level) => {
            const active = summary?.levelName === level.name;
            return (
              <View key={level.name} style={[styles.levelRow, { borderColor: active ? theme.primary : theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{level.name}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>{level.minPoints}+ points</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{level.benefits.join(' · ')}</Text>
              </View>
            );
          })}
        </Card>

        <Card>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, marginBottom: 4 }}>Gift cards</Text>
          <Text style={{ color: theme.textMuted, fontSize: 13, marginBottom: 10 }}>
            Buy a gift card and share the code. It can be used at checkout.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            {[50000, 100000, 200000].map((amount) => (
              <Btn
                key={amount}
                label={formatUGX(amount).replace('UGX ', '')}
                small
                variant="outline"
                loading={buying === amount}
                onPress={() => buy(amount)}
                style={{ flex: 1 }}
              />
            ))}
          </View>
          {notice ? <Text style={{ color: theme.accentText, fontSize: 13, marginBottom: 8 }}>{notice}</Text> : null}
          {cards.length === 0 ? (
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>No gift cards yet.</Text>
          ) : (
            cards.map((card) => (
              <View key={card.id} style={[styles.giftCard, { backgroundColor: theme.header }]}>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>GIFT CARD</Text>
                <Text style={{ color: theme.text, fontWeight: '800', letterSpacing: 1 }}>{card.code}</Text>
                <Text style={{ color: theme.accentText, fontWeight: '700' }}>{formatUGX(card.balance)}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>{card.active ? 'Active' : 'Not active / used up'}</Text>
              </View>
            ))
          )}
        </Card>

        {summary && summary.history.length > 0 ? (
          <Card>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, marginBottom: 8 }}>Points history</Text>
            {summary.history.map((entry) => (
              <View key={entry.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '600' }}>{entry.label}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>{new Date(entry.createdAt).toLocaleDateString('en-UG', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                </View>
                <Text style={{ color: entry.points >= 0 ? theme.success : theme.danger, fontWeight: '700' }}>
                  {entry.points >= 0 ? '+' : ''}{entry.points}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}

        <EmptyState title="Something sweet earns sweet things" body="Order, earn points, and redeem them at checkout." actionLabel="Order now" onAction={() => router.push('/menu')} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  progressTrack: { height: 8, borderRadius: 4, marginTop: 10, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
  levelRow: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
  giftCard: { borderRadius: 14, padding: 14, marginBottom: 8 },
});
