import { type ImageSourcePropType, Image } from 'react-native';

const SWAPPABLE_GIF: ImageSourcePropType = typeof process !== 'undefined' && process.env && process.env.EXPO_PUBLIC_SUPABASE_URL
  ? { uri: `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/twin-cakery-images/brand/dummy-slice.gif` }
  : require('../assets/images/cake-slice.gif');

const ASSET: ImageSourcePropType = SWAPPABLE_GIF;

export function CakeSliceImage() {
  return (
    <Image
      source={ASSET}
      style={styles.image}
      resizeMode="contain"
    />
  );
}

const styles = {
  image: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
} as const;
