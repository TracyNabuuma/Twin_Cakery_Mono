import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Banner, Category, Product } from '@twin-cakery/domain';

const KEY_PRODUCTS = 'tc.cache.products';
const KEY_CATEGORIES = 'tc.cache.categories';
const KEY_BANNERS = 'tc.cache.banners';
const KEY_PRODUCT = (id: string) => `tc.cache.product.${id}`;

async function read<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function write(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore cache write failures
  }
}

export async function getCachedProducts(): Promise<Product[] | null> {
  return read<Product[]>(KEY_PRODUCTS);
}
export async function setCachedProducts(products: Product[]): Promise<void> {
  await write(KEY_PRODUCTS, products);
}
export async function getCachedCategories(): Promise<Category[] | null> {
  return read<Category[]>(KEY_CATEGORIES);
}
export async function setCachedCategories(categories: Category[]): Promise<void> {
  await write(KEY_CATEGORIES, categories);
}
export async function getCachedBanners(): Promise<Banner[] | null> {
  return read<Banner[]>(KEY_BANNERS);
}
export async function setCachedBanners(banners: Banner[]): Promise<void> {
  await write(KEY_BANNERS, banners);
}
export async function getCachedProduct(id: string): Promise<Product | null> {
  return read<Product>(KEY_PRODUCT(id));
}
export async function setCachedProduct(product: Product): Promise<void> {
  await write(KEY_PRODUCT(product.id), product);
}
