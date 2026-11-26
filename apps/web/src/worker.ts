/**
 * Redirects the previous domain (minerva.build) to minervachain.org and serves the static site
 * for every other hostname. Runs before assets (run_worker_first) so the redirect applies to
 * every path.
 */
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const CANONICAL_HOST = "minervachain.org";
const LEGACY_HOSTS = new Set(["minerva.build", "www.minerva.build", "www.minervachain.org"]);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (LEGACY_HOSTS.has(url.hostname)) {
      url.hostname = CANONICAL_HOST;
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
