import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { ChevronDown, MapPin, Search } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { fulfilmentLabel, type Banner, type Product } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { BellButton, CartButton } from '@/components/Header';
import { ProductCard } from '@/components/ProductCard';
import { ProductImage, SectionTitle } from '@/components/ui';
import { useAddresses } from '@/store/addresses';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';
import { getCachedBanners, getCachedProducts, setCachedBanners, setCachedProducts } from '@/lib/catalogueCache';

export default function HomeScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const status = useSession((s) => s.status);
  const fulfilment = useCart((s) => s.fulfilment);
  const addressId = useCart((s) => s.addressId);
  const setAddressId = useCart((s) => s.setAddressId);
  const addresses = useAddresses((s) => s.items);
  const setAddresses = useAddresses((s) => s.setItems);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [addressPickerOpen, setAddressPickerOpen] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);
  const bannerScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const bannerStep = 270 + 12;

  const load = useCallback(async () => {
    if (products.length === 0 && banners.length === 0) {
      const [cp, cb] = await Promise.all([getCachedProducts(), getCachedBanners()]);
      if (cp) setProducts(cp);
      if (cb) setBanners(cb);
    }
    try {
      const [b, p] = await Promise.all([api.catalogue.banners(), api.catalogue.list()]);
      setBanners(b);
      setProducts(p);
      void setCachedBanners(b);
      void setCachedProducts(p);
      const customerId = useSession.getState().session?.user.id;
      if (customerId) {
        const list = await api.addresses.list(customerId);
        setAddresses(list);
        if (!useCart.getState().addressId && list[0]) setAddressId(list[0].id);
      }
    } catch {
      // ignore; keep last good data
    }
  }, [setAddresses, setAddressId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {};
    }, [load]),
  );

  useEffect(() => {
    const channel = supabase
      ? supabase
          .channel('catalogue-home')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => void load())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'banners' }, () => void load())
          .subscribe()
      : null;
    const timer = setInterval(() => void load(), 5000);
    return () => {
      if (channel) supabase?.removeChannel(channel);
      clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIndex((prev) => {
        const next = (prev + 1) % banners.length;
        bannerScrollRef.current?.scrollTo({ x: next * bannerStep, animated: true });
        return next;
      });
    }, 3500);
    return () => clearInterval(timer);
  }, [banners.length]);

  const name = status === 'authenticated' ? session?.user.firstName : status === 'guest' ? 'Guest' : 'Guest';
  const selectedAddress = addresses.find((a) => a.id === addressId) ?? addresses[0] ?? null;
  const greeting = status === 'authenticated' && session?.user.firstName ? `Welcome, ${session.user.firstName}` : 'Welcome, Guest';
  const popular = products.filter((p) => p.catalogueVisible).slice(0, 8);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: theme.header }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>{greeting}</Text>
          <Text style={{ color: theme.text, fontSize: 22, fontWeight: '800' }}>Twin Cakery</Text>
        </View>
        <BellButton />
        <CartButton />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 110 }} showsVerticalScrollIndicator={false} refreshControl={refreshControl}>
        <View style={[styles.serviceBar, { backgroundColor: theme.header }]}>
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}
            onPress={() => (addresses.length > 0 ? setAddressPickerOpen((v) => !v) : router.push('/addresses/edit'))}
          >
            <MapPin size={16} color={theme.accentText} />
            <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
              {fulfilment === 'pickup' ? 'Pickup at the bakery' : selectedAddress ? `${selectedAddress.labelText ?? selectedAddress.label} · ${selectedAddress.line}` : 'Add a delivery address'}
            </Text>
            <ChevronDown size={16} color={theme.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/schedule')}
            style={[styles.servicePill, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{fulfilmentLabel(fulfilment).toUpperCase()}</Text>
            <ChevronDown size={14} color={theme.text} />
          </Pressable>
        </View>

        {addressPickerOpen && addresses.length > 0 ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 8 }}>
            {addresses.map((address) => (
              <Pressable
                key={address.id}
                onPress={() => {
                  setAddressId(address.id);
                  setAddressPickerOpen(false);
                }}
                style={[styles.addressOption, { backgroundColor: theme.surface, borderColor: address.id === selectedAddress?.id ? theme.primary : theme.border }]}
              >
                <Text style={{ color: theme.text, fontWeight: '700' }}>{address.labelText ?? address.label}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>{address.line}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
          <Pressable
            onPress={() => router.push('/menu')}
            style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Search size={18} color={theme.textMuted} />
            <TextInput
              placeholder="Search cakes, pastries, treats…"
              placeholderTextColor={theme.textMuted}
              editable={false}
              pointerEvents="none"
              style={{ flex: 1, color: theme.text }}
            />
          </Pressable>
        </View>

        <ScrollView
          ref={bannerScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={bannerStep}
          decelerationRate="fast"
          onMomentumScrollEnd={(event) => {
            const next = Math.round(event.nativeEvent.contentOffset.x / bannerStep);
            setBannerIndex(Math.max(0, Math.min(banners.length - 1, next)));
          }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingTop: 16 }}
        >
          {banners.map((banner) => (
            <View key={banner.id} style={[styles.banner, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <ProductImage image={banner.image} label={banner.title} height={110} rounded={0} />
              <View style={styles.bannerBody}>
                <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16 }}>{banner.title}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{banner.subtitle}</Text>
                <Pressable
                  onPress={() => {
                    const link = banner.link?.trim();
                    if (!link) return router.push('/menu');
                    if (/^https?:\/\//i.test(link)) void Linking.openURL(link);
                    else router.push(link as any);
                  }}
                  style={[styles.bannerBtn, { backgroundColor: theme.header }]}
                >
                  <Text style={{ color: theme.accentText, fontWeight: '700', fontSize: 12 }}>Explore</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingTop: 24 }}>
          <SectionTitle title={`You may like this, ${name}`} actionLabel="View all" onAction={() => router.push('/menu')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
            {popular.map((product) => (
              <ProductCard key={product.id} product={product} width={168} />
            ))}
          </ScrollView>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 24 }}>
          <Pressable
            onPress={() => router.push('/custom')}
            style={[styles.customCard, { backgroundColor: theme.strong }]}
          >
            <Text style={{ color: theme.onStrong, fontSize: 18, fontWeight: '800' }}>Dreaming of a custom cake?</Text>
            <Text style={{ color: theme.onStrong, opacity: 0.8, marginTop: 4, fontSize: 13 }}>
              Tell us the occasion and we&apos;ll send a quote.
            </Text>
            <Text style={{ color: theme.primary, fontWeight: '700', marginTop: 10 }}>Request a custom cake →</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  serviceBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  servicePill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, height: 48 },
  banner: { width: 270, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  bannerBody: { padding: 12 },
  bannerBtn: { marginTop: 10, borderRadius: 999, paddingVertical: 8, alignItems: 'center' },
  customCard: { borderRadius: 16, padding: 18 },
  addressOption: { borderRadius: 14, borderWidth: 1.5, padding: 12 },
});
