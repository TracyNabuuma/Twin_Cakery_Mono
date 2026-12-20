import { useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card } from '@/components/ui';

const FAQS = [
  { q: 'How do I know when my order is ready?', a: 'You will get a notification and the order screen updates through Received, Confirmed, Baking, Decorating, Ready and On the way. Pickup orders show Ready for pickup instead.' },
  { q: 'Can I cancel my order?', a: 'Yes, free of charge any time before baking starts. Open the order and tap Cancel order. After baking starts, please chat with us and a manager will review the request.' },
  { q: 'How does the deposit work for custom cakes?', a: 'Custom and large cakes can be paid with a deposit of at least 30% (minimum UGX 20,000). The balance is due before dispatch or at pickup.' },
  { q: 'Can I pay cash?', a: 'Cash on delivery is offered only when every item in your order is ready stock. Custom cakes take a deposit first and cannot be paid cash only.' },
  { q: 'What is Bring to my car?', a: 'Choose Bring to my car at checkout and add your car make, colour and number plate. Park outside and tap "I\'ve arrived" on the order — our team gets an alert and brings your order out.' },
  { q: 'How do delivery fees work?', a: 'Delivery is charged by zone. Our team can adjust the fee on a single order if needed, and that change is logged.' },
  { q: 'How do rewards points work?', a: 'Earn 1 point for every UGX 1,000 paid. 100 points = UGX 5,000 off at checkout. Levels unlock extra benefits.' },
  { q: 'How do gift cards work?', a: 'Buy a gift card from the Rewards tab and share the code. Enter the code under Promo & rewards at checkout to apply the balance.' },
  { q: 'How do I book a course seat?', a: 'Visit the Twin Cakery website Courses page, pick a session and pay online. Your seat is held while payment is pending and confirmed once paid.' },
];

export default function HelpScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Help & FAQs" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 10 }} refreshControl={refreshControl}>
        {FAQS.map((faq, index) => {
          const expanded = open === index;
          return (
            <Pressable key={faq.q} onPress={() => setOpen(expanded ? null : index)}>
              <Card>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{faq.q}</Text>
                {expanded ? (
                  <Text style={{ color: theme.textMuted, marginTop: 8, lineHeight: 20 }}>{faq.a}</Text>
                ) : null}
              </Card>
            </Pressable>
          );
        })}
        <Card style={{ marginTop: 8 }}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Still need a hand?</Text>
          <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4, marginBottom: 10 }}>
            Chat with our customer service team — we reply in the app.
          </Text>
          <Btn label="Chat with us" onPress={() => router.push('/chat')} />
        </Card>
      </ScrollView>
    </View>
  );
}
