import { useEffect, useState } from "react";
import { QueryClient, keepPreviousData, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilterValues } from "./components/FilterValues";
import { codeFilesByModel } from "./components/codeFiles";
import { byRelevanceTo } from "./components/relevance";
import { getAllModels, sortRepositoryTree } from "./components/Utils";

const ONE_HOUR_MS = 60 * 60 * 1000;
const RETRY_DELAY_MS = 1000;
const SUGGESTION_MIN_LENGTH = 3;
const SUGGESTION_TYPING_PAUSE_MS = 300;

const noSearchResults = { repositoryTree: null, models: [] };
const noSuggestions = [];

/**
 * Creates the cache for all server data. The backend changes its data only with the daily crawl, so a response
 * counts as current for an hour and needs no new request until then. After that, the cache still answers at once
 * while a background request refreshes it the next time a component asks for the data, so a tab left open catches
 * up with a crawl. Nothing is dropped from the cache before the page is reloaded.
 *
 * The user waits for every request, and a failed search reads like one without matches. So a request that fails
 * on the network or with a server error is tried once more after a second, which bridges a short glitch without a
 * long wait; client errors are not retried. A request that still fails is sent again when a component asks for its
 * data anew.
 */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: ONE_HOUR_MS,
        gcTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: (failureCount, error) => failureCount < 1 && isTransient(error),
        retryDelay: RETRY_DELAY_MS,
      },
    },
  });

/**
 * Loads a search: the repository tree and its models in the order the result list shows them. `filters` maps the
 * FilterValues keys to arrays of values; missing keys mean no filter. While another search loads, the data of the
 * previous one stays. A search made before comes from the cache, without a request during the first hour.
 * The data names the `query` it was loaded for, has `repositoryTree` null and no models when nothing matches, and is
 * null itself when `query` is null, which means no search.
 */
export function useSearchResults(query, filters) {
  const isSearching = query !== null;
  return useQuery({
    ...searchResultsQuery(query, filters),
    enabled: isSearching,
    initialData: isSearching ? undefined : null,
    // The placeholder is the data of the last query that had any. Without a search that is null, so a search from the
    // home page shows as loading instead of bringing back the results left on the way there.
    placeholderData: (previousData) => previousData ?? undefined,
  });
}

/**
 * Returns a function that loads a search outside of rendering, for example on a click, with the data shape of
 * useSearchResults. It answers from the cache when it can and rejects when the request fails.
 */
export function useLoadSearchResults() {
  const queryClient = useQueryClient();
  return (query, filters) => queryClient.fetchQuery(searchResultsQuery(query, filters));
}

/**
 * Returns model names to suggest for a search term, for the same filters as useSearchResults. A request goes out
 * once the user pauses typing and the term has at least three characters.
 */
export function useSuggestions(term, filters) {
  const debouncedTerm = useDebouncedValue(term, SUGGESTION_TYPING_PAUSE_MS) ?? "";
  const isLongEnough = term.length >= SUGGESTION_MIN_LENGTH;
  const normalizedFilters = normalizeFilters(filters);
  const { data } = useQuery({
    queryKey: ["suggestions", debouncedTerm, normalizedFilters],
    queryFn: ({ signal }) => fetchSuggestions(debouncedTerm, normalizedFilters, signal),
    enabled: isLongEnough && debouncedTerm.length >= SUGGESTION_MIN_LENGTH,
    placeholderData: keepPreviousData,
    // By the time a retry answered, the user has typed on.
    retry: false,
  });
  return (isLongEnough && data) || noSuggestions;
}

/**
 * Searches the text of the model files for any of the texts. `filesByModel` holds the files found (codeFiles.js), those
 * of the previous texts while others load, and is null without texts, before the first answer and after a failure.
 */
export function useCodeSearch(searchTexts) {
  const isSearching = searchTexts.length > 0;
  const { data, isPending, isPlaceholderData, isError } = useQuery({
    ...codeSearchQuery(searchTexts),
    enabled: isSearching,
    initialData: isSearching ? undefined : null,
    // As in useSearchResults: without texts the data is null, so files found before a pause do not come back.
    placeholderData: (previousData) => previousData ?? undefined,
  });
  return {
    filesByModel: data ?? null,
    isLoading: isPending || isPlaceholderData,
    failed: isError && !data,
  };
}

/**
 * Returns a function that loads a search in the model texts outside of rendering, as useLoadSearchResults does for the
 * models.
 */
export function useLoadCodeSearch() {
  const queryClient = useQueryClient();
  return (searchTexts) => queryClient.fetchQuery(codeSearchQuery(searchTexts));
}

/** Loads one model with its file content and catalogue files. The data is null when the backend does not know it. */
export const useModel = (md5, name) =>
  useQuery({
    queryKey: ["model", md5, name],
    queryFn: ({ signal }) => fetchJson(`/model/${md5}/${name}`, signal),
  });

/**
 * Finds the texts in the file of a model. `matches` are the statements found in the order of the file, none also for a
 * model without a file, and null without texts, before the answer and after a failure. The detail page waits for the
 * answer, so a failed request is not repeated: that would hold back the model for another second.
 */
export function useModelMatches(md5, name, searchTexts) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["modelMatches", md5, name, searchTexts],
    queryFn: ({ signal }) => fetchModelMatches(md5, name, searchTexts, signal),
    enabled: searchTexts.length > 0,
    retry: false,
  });
  return { matches: data ?? null, isLoading, failed: isError && !data };
}

/** Loads the version of the running application. */
export const useVersion = () =>
  useQuery({
    queryKey: ["version"],
    queryFn: ({ signal }) => fetchText("/version", signal),
  });

function searchResultsQuery(query, filters) {
  const normalizedFilters = normalizeFilters(filters);
  return queryOptions({
    queryKey: ["search", query, normalizedFilters],
    queryFn: ({ signal }) => fetchSearchResults(query, normalizedFilters, signal),
  });
}

function codeSearchQuery(searchTexts) {
  return queryOptions({
    queryKey: ["codeSearch", searchTexts],
    queryFn: ({ signal }) => fetchCodeFiles(searchTexts, signal),
  });
}

/** Gives every filter key an array, so that equal filters share one cache entry. */
const normalizeFilters = (filters = {}) =>
  Object.fromEntries(Object.values(FilterValues).map((key) => [key, filters[key] ?? []]));

function toSearchParams(query, filters) {
  const params = new URLSearchParams({ query });
  Object.entries(filters).forEach(([key, values]) => values.forEach((value) => params.append(key, value)));
  return params;
}

async function fetchSearchResults(query, filters, signal) {
  const repositoryTree = await fetchJson("/search?" + toSearchParams(query, filters), signal);
  if (repositoryTree === null) {
    return { query, ...noSearchResults };
  }
  sortRepositoryTree(repositoryTree.subsidiarySites);
  return { query, repositoryTree, models: getAllModels(repositoryTree).sort(byRelevanceTo(query)) };
}

const toTextParams = (searchTexts) => new URLSearchParams(searchTexts.map((text) => ["text", text]));

async function fetchCodeFiles(searchTexts, signal) {
  const { files } = await fetchJson("/search/code?" + toTextParams(searchTexts), signal);
  return codeFilesByModel(files);
}

async function fetchModelMatches(md5, name, searchTexts, signal) {
  return (await fetchJson(`/model/${md5}/${name}/matches?${toTextParams(searchTexts)}`, signal)) ?? [];
}

async function fetchSuggestions(term, filters, signal) {
  const suggestions = await fetchJson("/search/suggest?" + toSearchParams(term, filters), signal);
  return [...new Set(suggestions ?? [])];
}

/** Resolves to the parsed body, or to null for 204 No Content; rejects for a status outside 200 to 299. */
async function fetchJson(url, signal) {
  const response = await fetchOk(url, signal);
  return response.status === 204 ? null : response.json();
}

async function fetchText(url, signal) {
  const response = await fetchOk(url, signal);
  return response.text();
}

class HttpError extends Error {
  constructor(url, status) {
    super(`GET ${url} failed with status ${status}`);
    this.name = "HttpError";
    this.status = status;
  }
}

async function fetchOk(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new HttpError(url, response.status);
  }
  return response;
}

/** A network failure (fetch rejects with a TypeError) or a server error may be gone a moment later. */
const isTransient = (error) => error instanceof TypeError || (error instanceof HttpError && error.status >= 500);

/**
 * Returns the value once it has stopped changing for `delayMs`, and undefined until then. Unlike the debounce hooks
 * of libraries such as use-debounce, the initial value waits as well instead of counting at once, so a value that
 * changes right after mount sends no request: the Autocomplete clears the prefilled search field of a shared link.
 * A prefilled value that stays counts after the delay like any other.
 */
function useDebouncedValue(value, delayMs) {
  const [debouncedValue, setDebouncedValue] = useState();
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedValue(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);
  return debouncedValue;
}
