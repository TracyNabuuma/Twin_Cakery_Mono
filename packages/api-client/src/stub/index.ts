import type { TwinApi } from '../types';
import { createCustomerApi } from './customer';
import { createOpsApi } from './ops';
import { createStubStore, type StorageLike, type StubStore } from './store';

export type StubApiOptions = {
  storage?: StorageLike;
};

export type StubTwinApi = TwinApi & { __store: StubStore };

export async function createStubApi(options: StubApiOptions = {}): Promise<StubTwinApi> {
  const store = await createStubStore(options.storage);
  return {
    ...createCustomerApi(store),
    ...createOpsApi(store),
    __store: store,
  };
}

export type { StorageLike } from './store';
export { ApiError } from './helpers';
export { STAFF_ACCESS_CODES } from './seed';
