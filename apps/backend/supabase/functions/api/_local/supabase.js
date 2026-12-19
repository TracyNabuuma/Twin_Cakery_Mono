// Tiny PostgREST client that covers the query builder calls used by the API.
// Replaces the heavy npm:@supabase/supabase-js package so edge workers start fast.

const REQUEST_TIMEOUT_MS = 15000;

function buildQuery(filters, orders, limit) {
  const parts = [];
  for (const [col, op, value] of filters) {
    const name = encodeURIComponent(col);
    if (op === 'in') {
      const list = (value ?? []).map((v) => encodeURIComponent(String(v))).join(',');
      parts.push(`${name}=in.(${list})`);
    } else if (op === 'is') {
      parts.push(`${name}=is.${value}`);
    } else {
      parts.push(`${name}=${op}.${encodeURIComponent(String(value))}`);
    }
  }
  if (orders.length) parts.push(`order=${orders.map((o) => encodeURIComponent(o)).join(',')}`);
  if (limit != null) parts.push(`limit=${encodeURIComponent(String(limit))}`);
  return parts.join('&');
}

class QueryBuilder {
  constructor(base, key, table, fetchImpl) {
    this.base = base;
    this.key = key;
    this.table = table;
    this.fetchImpl = fetchImpl;
    this.method = 'GET';
    this.selectCols = null;
    this.payload = undefined;
    this.merge = false;
    this.filters = [];
    this.orders = [];
    this.limitCount = null;
    this.mode = null; // 'single' | 'maybeSingle'
  }

  select(cols = '*') {
    this.selectCols = cols;
    return this;
  }
  insert(values) {
    this.method = 'POST';
    this.payload = values;
    return this;
  }
  update(values) {
    this.method = 'PATCH';
    this.payload = values;
    return this;
  }
  upsert(values) {
    this.method = 'POST';
    this.payload = values;
    this.merge = true;
    return this;
  }
  delete() {
    this.method = 'DELETE';
    return this;
  }
  eq(col, value) {
    this.filters.push(value === null ? [col, 'is', 'null'] : [col, 'eq', value]);
    return this;
  }
  neq(col, value) {
    this.filters.push(value === null ? [col, 'is', 'not.null'] : [col, 'neq', value]);
    return this;
  }
  gt(col, value) { this.filters.push([col, 'gt', value]); return this; }
  gte(col, value) { this.filters.push([col, 'gte', value]); return this; }
  lt(col, value) { this.filters.push([col, 'lt', value]); return this; }
  lte(col, value) { this.filters.push([col, 'lte', value]); return this; }
  like(col, value) { this.filters.push([col, 'like', value]); return this; }
  ilike(col, value) { this.filters.push([col, 'ilike', value]); return this; }
  in(col, values) { this.filters.push([col, 'in', values]); return this; }
  is(col, value) { this.filters.push([col, 'is', value === null ? 'null' : String(value)]); return this; }
  order(col, options = {}) {
    this.orders.push(`${col}.${options.ascending === false ? 'desc' : 'asc'}`);
    return this;
  }
  limit(count) {
    this.limitCount = count;
    return this;
  }
  single() {
    this.mode = 'single';
    return this;
  }
  maybeSingle() {
    this.mode = 'maybeSingle';
    return this;
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject);
  }

  async execute() {
    const params = [];
    if (this.selectCols) params.push(`select=${encodeURIComponent(this.selectCols)}`);
    const rest = buildQuery(this.filters, this.orders, this.limitCount);
    if (rest) params.push(rest);
    const url = `${this.base}/${encodeURIComponent(this.table)}${params.length ? `?${params.join('&')}` : ''}`;
    const headers = {
      apikey: this.key,
      authorization: `Bearer ${this.key}`,
      accept: 'application/json',
    };
    const prefer = [];
    if (this.merge) prefer.push('resolution=merge-duplicates');
    if (this.selectCols && this.method !== 'GET') prefer.push('return=representation');
    if (prefer.length) headers.prefer = prefer.join(',');
    const init = { method: this.method, headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) };
    if (this.payload !== undefined) {
      headers['content-type'] = 'application/json';
      init.body = JSON.stringify(this.payload);
    }

    let response;
    try {
      response = await this.fetchImpl(url, init);
    } catch (err) {
      return { data: null, error: { message: err?.message ?? 'Network error' } };
    }
    const text = await response.text().catch(() => '');
    let payload = null;
    if (text) {
      try { payload = JSON.parse(text); } catch { payload = null; }
    }
    if (!response.ok) {
      const message = payload?.message ?? payload?.error_description ?? payload?.error ?? (text || `HTTP ${response.status}`);
      return { data: null, error: { message, details: payload?.details, hint: payload?.hint, code: payload?.code } };
    }

    let data = payload;
    if (this.mode === 'single') {
      if (Array.isArray(data)) {
        if (data.length !== 1) {
          return { data: null, error: { message: 'Expected one row but got ' + data.length, code: 'PGRST116' } };
        }
        data = data[0];
      } else if (data == null) {
        return { data: null, error: { message: 'Expected one row but got none', code: 'PGRST116' } };
      }
    } else if (this.mode === 'maybeSingle') {
      if (Array.isArray(data)) {
        if (data.length > 1) {
          return { data: null, error: { message: 'Expected at most one row but got ' + data.length, code: 'PGRST116' } };
        }
        data = data.length === 1 ? data[0] : null;
      }
    }
    return { data, error: null };
  }
}

export function createClient(url, key, options = {}) {
  const restBase = `${String(url).replace(/\/$/, '')}/rest/v1`;
  const fetchImpl = options.global?.fetch ?? fetch;
  return {
    from(table) {
      return new QueryBuilder(restBase, key, table, fetchImpl);
    },
  };
}
