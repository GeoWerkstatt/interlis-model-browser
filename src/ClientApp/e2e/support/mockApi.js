import { findModelDetails } from "../fixtures/modelDetails.js";
import { searchResult } from "../fixtures/searchResult.js";

/**
 * Stubs every backend endpoint the SPA calls, so the specs run against the Vite dev server alone and a
 * forgotten stub never reaches the Vite proxy.
 *
 * A handler gets the request's query parameters and returns the options for `route.fulfill`, for example `{ json }` or
 * `{ status: 204 }`. The model handler gets md5 and name instead, the matches handler gets them after the parameters. A
 * handler may return a promise to delay the response.
 *
 * Returns the recorded requests per endpoint, so a spec can check what the app sends, for example the filters
 * of an embedded link.
 */
export async function mockApi(page, handlers = {}) {
  const respond = {
    version: () => ({ body: "1.0.0", contentType: "text/plain" }),
    search: (params) => {
      const tree = keepRepositories(searchResult, params.getAll("repositoryNames"));
      return tree ? { json: tree } : { status: 204 };
    },
    suggest: () => ({ json: [] }),
    code: () => ({ json: { totalCount: 0, files: [] } }),
    model: (md5, name) => {
      const details = findModelDetails(md5, name);
      return details ? { json: details } : { status: 204 };
    },
    matches: () => ({ json: [] }),
    ...handlers,
  };
  const requests = { search: [], suggest: [], code: [], model: [], matches: [] };

  await page.route(
    (url) => url.pathname === "/version",
    async (route) => route.fulfill(await respond.version()),
  );
  await page.route(
    (url) => url.pathname === "/search",
    async (route) => {
      const params = new URL(route.request().url()).searchParams;
      requests.search.push(params);
      await route.fulfill(await respond.search(params));
    },
  );
  await page.route(
    (url) => url.pathname.startsWith("/search/suggest"),
    async (route) => {
      const params = new URL(route.request().url()).searchParams;
      requests.suggest.push(params);
      await route.fulfill(await respond.suggest(params));
    },
  );
  await page.route(
    (url) => url.pathname === "/search/code",
    async (route) => {
      const params = new URL(route.request().url()).searchParams;
      requests.code.push(params);
      await route.fulfill(await respond.code(params));
    },
  );
  await page.route(
    (url) => url.pathname.startsWith("/model/"),
    async (route) => {
      const [, , md5, name] = new URL(route.request().url()).pathname.split("/").map(decodeURIComponent);
      requests.model.push({ md5, name });
      await route.fulfill(await respond.model(md5, name));
    },
  );
  // Registered after the route of the models, which it overrides: Playwright asks the newest route first.
  await page.route(
    (url) => /^\/model\/[^/]+\/[^/]+\/matches$/.test(url.pathname),
    async (route) => {
      const url = new URL(route.request().url());
      const [, , md5, name] = url.pathname.split("/").map(decodeURIComponent);
      requests.matches.push({ md5, name, texts: url.searchParams.getAll("text") });
      await route.fulfill(await respond.matches(url.searchParams, md5, name));
    },
  );

  return requests;
}

/**
 * Applies the repository filter of `GET /search` to a repository tree, as the backend does: only the named
 * repositories keep their models, and branches without models are pruned. Returns null when no model is left,
 * for which the backend answers 204. Without names the tree stays as it is.
 */
function keepRepositories(tree, repositoryNames) {
  if (repositoryNames.length === 0) {
    return tree;
  }
  const prune = (node) => {
    const subsidiarySites = node.subsidiarySites.map(prune).filter(Boolean);
    const models = repositoryNames.includes(node.name) ? node.models : [];
    return models.length > 0 || subsidiarySites.length > 0 ? { ...node, models, subsidiarySites } : null;
  };
  return prune(tree);
}
