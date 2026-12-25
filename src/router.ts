export type Route = {
  path: string;
  params: Record<string, string>;
};

type Listener = (route: Route) => void;

class Router {
  private listeners: Set<Listener> = new Set();
  public currentRoute: Route = { path: "/", params: {} };
  /** Where this page is in the history: 0 is the first page after the start */
  public position = 0;
  private newest = 0;
  /** True after Back or Forward */
  public returning = false;

  constructor() {
    this.position = this.newest = history.state?.position ?? 0;
    window.addEventListener("hashchange", () => this.handleHashChange());
    this.handleHashChange(true);
  }

  public get canGoBack() { return this.position > 0; }
  public get canGoForward() { return this.position < this.newest; }

  private handleHashChange(first = false) {
    this.returning = typeof history.state?.position === "number";
    if (this.returning) {
      this.position = history.state.position;
    } else {
      if (!first) this.newest = ++this.position;
      history.replaceState({ position: this.position }, "");
    }

    const [path, query] = (window.location.hash.slice(1) || "/").split("?");
    this.currentRoute = { path, params: Object.fromEntries(new URLSearchParams(query)) };
    this.listeners.forEach((l) => l(this.currentRoute));
  }

  public navigate(path: string, params?: Record<string, string>) {
    window.location.hash = params ? `#${path}?${new URLSearchParams(params)}` : `#${path}`;
  }

  public subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const router = new Router();
