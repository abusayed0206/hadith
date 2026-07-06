export type Route = {
  path: string;
  params: Record<string, string>;
};

type Listener = (route: Route) => void;

class Router {
  private listeners: Set<Listener> = new Set();
  public currentRoute: Route = { path: "/", params: {} };

  constructor() {
    window.addEventListener("hashchange", () => this.handleHashChange());
    this.handleHashChange();
  }

  private handleHashChange() {
    const hash = window.location.hash.slice(1) || "/";
    const [path, queryString] = hash.split("?");
    const params: Record<string, string> = {};

    if (queryString) {
      const searchParams = new URLSearchParams(queryString);
      searchParams.forEach((value, key) => {
        params[key] = value;
      });
    }

    this.currentRoute = { path, params };
    this.listeners.forEach((l) => l(this.currentRoute));
  }

  public navigate(path: string, params?: Record<string, string>) {
    let url = `#${path}`;
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => searchParams.append(key, value));
      url += `?${searchParams.toString()}`;
    }
    window.location.hash = url;
  }

  public subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const router = new Router();
