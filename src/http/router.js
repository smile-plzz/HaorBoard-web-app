/** Minimal router. Patterns use :name segments, for example /api/boats/:slug. */
export function createRouter() {
  const routes = [];
  const add = method => (pattern, handler) => {
    const names = [];
    const source = pattern.replace(/:([a-z_]+)/gi, (_, name) => { names.push(name); return '([^/]+)'; });
    routes.push({ method, regex: new RegExp(`^${source}$`), names, handler });
  };
  return {
    get: add('GET'), post: add('POST'), put: add('PUT'), patch: add('PATCH'), delete: add('DELETE'),
    match(method, pathname) {
      const wanted = method === 'HEAD' ? 'GET' : method;
      for (const route of routes) {
        if (route.method !== wanted) continue;
        const found = route.regex.exec(pathname);
        if (!found) continue;
        let params;
        try {
          params = Object.fromEntries(route.names.map((name, i) => [name, decodeURIComponent(found[i + 1])]));
        } catch {
          return null;
        }
        return { handler: route.handler, params };
      }
      return null;
    }
  };
}
