import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@twin-cakery/theme/native';
import { ProductImage } from './ui';

const AUTO_SLIDE_MS = 3500;

/**
 * Product details carousel. Shows the main image first, then the extra product
 * images. Slides forward on its own and follows a manual swipe.
 */
export function ProductGallery({
  images,
  label,
  height = 220,
}: {
  images: (string | null | undefined)[];
  label: string;
  height?: number;
}) {
  const { theme } = useTheme();
  const urls = [...new Set(images.filter((url): url is string => Boolean(url && String(url).trim())))];
  const slides: (string | null)[] = urls.length > 0 ? urls : [null];
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const setCurrent = (next: number) => {
    const safe = Math.max(0, Math.min(slides.length - 1, next));
    indexRef.current = safe;
    setIndex(safe);
  };

  useEffect(() => {
    if (slides.length <= 1 || width <= 0) return;
    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % slides.length;
      scrollRef.current?.scrollTo({ x: next * width, animated: true });
      setCurrent(next);
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [slides.length, width]);

  return (
    <View
      style={styles.wrap}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (next > 0 && Math.abs(next - width) > 1) {
          setWidth(next);
          scrollRef.current?.scrollTo({ x: indexRef.current * next, animated: false });
        }
      }}
    >
      {width > 0 ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(event) => {
            setCurrent(Math.round(event.nativeEvent.contentOffset.x / width));
          }}
        >
          {slides.map((url, i) => (
            <View key={`${url ?? 'placeholder'}-${i}`} style={{ width }}>
              <ProductImage image={url} label={label} height={height} rounded={16} />
            </View>
          ))}
        </ScrollView>
      ) : (
        <ProductImage image={slides[0]} label={label} height={height} rounded={16} />
      )}
      {slides.length > 1 ? (
        <View style={styles.dots} pointerEvents="none">
          {slides.map((_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i === index ? theme.primary : '#FFFFFFCC' }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
  dots: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
