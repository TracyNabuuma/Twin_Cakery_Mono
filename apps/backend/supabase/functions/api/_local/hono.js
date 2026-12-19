// Tiny Hono-compatible router for the Twin Cakery edge function.
// The local edge runtime kills workers that spend too much CPU starting up,
// so we avoid loading the npm Hono package and keep only what this API uses.

class RequestWrap {
  constructor(req) {
    this.raw = req;
    this.method = req.method;
    this._json = undefined;
    this._hasJson = false;
  }
  json() {
    if (!this._hasJson) {
      this._hasJson = true;
      this._json = this.raw.json().catch(() => { throw new Error('Invalid JSON body'); });
    }
    return this._json;
  }
  query(key) {
    const url = new URL(this.raw.url);
    if (key === undefined) return Object.fromEntries(url.searchParams.entries());
    return url.searchParams.get(key) ?? undefined;
  }
  header(name) {
    return this.raw.headers.get(name) ?? undefined;
  }
}

class Context {
  constructor(req) {
    this.req = new RequestWrap(req);
    this._headers = new Headers();
  }
  setHeader(name, value) {
    this._headers.set(name, value);
  }
  body(data, status = 200, extraHeaders = {}) {
    const headers = new Headers(this._headers);
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
    return new Response(data, { status, headers });
  }
  json(data, status = 200) {
    return this.body(JSON.stringify(data), status, { 'content-type': 'application/json; charset=UTF-8' });
  }
}

function createRouter() {
  const routes = [];
  const middlewares = [];
  let errorHandler = null;
  let basePath = '';

  const normalize = (path) => (path.startsWith('/') ? path : `/${path}`);

  const app = {
    basePath(prefix) {
      basePath = prefix.replace(/\/$/, '');
      return app;
    },
    use(pattern, handler) {
      if (pattern === '*' || pattern === '/*') middlewares.push(handler);
      return app;
    },
    on(method, path, handler) {
      const methods = Array.isArray(method) ? method : [method];
      for (const m of methods) routes.push({ method: String(m).toUpperCase(), path: normalize(path), handler });
      return app;
    },
    get(path, handler) { return app.on('GET', path, handler); },
    post(path, handler) { return app.on('POST', path, handler); },
    patch(path, handler) { return app.on('PATCH', path, handler); },
    put(path, handler) { return app.on('PUT', path, handler); },
    delete(path, handler) { return app.on('DELETE', path, handler); },
    onError(handler) { errorHandler = handler; return app; },
    async fetch(request) {
      const url = new URL(request.url);
      let pathname = url.pathname;
      if (basePath && pathname.startsWith(basePath)) pathname = pathname.slice(basePath.length) || '/';
      const method = request.method.toUpperCase();
      const route = routes.find((r) => r.method === method && r.path === pathname);
      const c = new Context(request);
      const terminal = async () => {
        if (!route) return c.json({ error: 'Not found' }, 404);
        return route.handler(c);
      };
      const compose = (index) => async () => {
        if (index >= middlewares.length) return terminal();
        const mw = middlewares[index];
        let nextCalled = false;
        let nextResponse;
        const next = async () => {
          if (nextCalled) return nextResponse;
          nextCalled = true;
          nextResponse = await compose(index + 1)();
          return nextResponse;
        };
        const result = await mw(c, next);
        return result ?? (nextCalled ? nextResponse : await next());
      };
      try {
        return await compose(0)();
      } catch (err) {
        if (errorHandler) {
          try {
            return await errorHandler(err, c);
          } catch (inner) {
            return c.json({ error: inner?.message ?? 'Server error' }, 500);
          }
        }
        return c.json({ error: err?.message ?? 'Server error' }, 500);
      }
    },
    request(path, init) {
      return app.fetch(new Request(`http://localhost${normalize(path)}`, init));
    },
  };
  return app;
}

export class Hono {
  constructor() {
    return createRouter();
  }
}

export function cors(options = {}) {
  const allowOrigin = options.origin ?? '*';
  const allowMethods = (options.allowMethods ?? ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']).join(', ');
  const defaultHeaders = (options.allowHeaders ?? ['Content-Type']).join(', ');
  return async (c, next) => {
    c.setHeader('Access-Control-Allow-Origin', allowOrigin);
    c.setHeader('Access-Control-Allow-Methods', allowMethods);
    if (c.req.method === 'OPTIONS') {
      const requested = c.req.header('access-control-request-headers');
      c.setHeader('Access-Control-Allow-Headers', requested ? `${defaultHeaders}, ${requested}` : defaultHeaders);
      c.setHeader('Access-Control-Max-Age', '600');
      return c.body(null, 204);
    }
    await next();
  };
}
