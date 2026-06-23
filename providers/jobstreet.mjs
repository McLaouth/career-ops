// @ts-check
/** @typedef {import('./_types.js').Provider} Provider */

// Jobstreet / SEEK provider — NOTE: The old REST API (chalice-search) was
// deprecated by SEEK. As of 2026, Jobstreet uses a GraphQL endpoint at
// https://id.jobstreet.com/graphql. This provider needs a rewrite to use the
// new GraphQL schema. Until then, the provider is DISABLED.
//
// The provider still loads without error but fetch() will throw a clear
// message directing maintainers to the new GraphQL endpoint.
//
// Portal entry fields:
//   provider: jobstreet  — must be set explicitly (no auto-detect)
//
// Future implementation notes:
//   - Endpoint: https://id.jobstreet.com/graphql
//   - Method: POST with application/json
//   - Known operations observed in network traffic: job search queries
//   - The older chalice-search API at /api/chalice-search/v4/search now
//     returns 404 even from browser contexts.

const DEFAULT_API = 'https://id.jobstreet.com/graphql';
const DEFAULT_SITE_KEY = 'ID-Main';
const DEFAULT_PAGE_SIZE = 30;
const DEFAULT_MAX_PAGES = 3;

const ALLOWED_JOBSTREET_HOSTS = new Set([
  'id.jobstreet.com',
  'www.jobstreet.com',
  'www.jobstreet.co.id',
  'jobstreet.com',
  'jobstreet.co.id',
  'sg.jobstreet.com',
  'my.jobstreet.com',
  'www.seek.com.au',
  'www.seek.co.nz',
]);

/** @param {string} url */
function assertJobstreetUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`jobstreet: invalid URL: ${url}`);
  }
  if (parsed.protocol !== 'https:') throw new Error(`jobstreet: URL must use HTTPS: ${url}`);
  if (!ALLOWED_JOBSTREET_HOSTS.has(parsed.hostname))
    throw new Error(`jobstreet: untrusted hostname "${parsed.hostname}" — must be one of: ${[...ALLOWED_JOBSTREET_HOSTS].join(', ')}`);
  return url;
}

/**
 * Derive the job detail base URL from the API hostname.
 * e.g. id.jobstreet.com → https://id.jobstreet.com
 * @param {string} apiUrl
 * @returns {string}
 */
function deriveBaseUrl(apiUrl) {
  try {
    const parsed = new URL(apiUrl);
    return `${parsed.protocol}//${parsed.hostname}`;
  } catch {
    return 'https://id.jobstreet.com';
  }
}

// NaN-safe Date.parse
function toEpochMs(value) {
  if (!value) return undefined;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/**
 * Parse a single Jobstreet/SEEK API result into the canonical Job shape.
 * The SEEK chalice-search API returns objects like:
 *   {
 *     id: 123456,
 *     title: "Senior Data Scientist",
 *     teaser: "...",
 *     bulletText: [...],
 *     branding: { companyName: "Tech Corp" },
 *     location: "Jakarta Selatan",
 *     listingDate: "2026-06-15T00:00:00Z",
 *     salary: "Rp 15.000.000 - 25.000.000 per month",
 *     jobUrl: "/id/job/123456",
 *     ...
 *   }
 *
 * This parser is exported as a named export for unit tests.
 *
 * @param {any} item — raw API result item
 * @param {string} baseUrl — scheme + hostname for resolving relative job URLs
 * @param {string} fallbackCompany — company name fallback from the portal entry
 * @returns {{title: string, url: string, company: string, location: string, postedAt: number|undefined}|null}
 */
export function parseJobstreetItem(item, baseUrl, fallbackCompany) {
  if (!item || typeof item !== 'object') return null;

  const title = (item.title || '').trim();
  if (!title) return null;

  // Resolve job URL — can be relative (/id/job/123) or absolute
  let url = '';
  const rawUrl = item.jobUrl || '';
  if (rawUrl) {
    try {
      // Try absolute first
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        url = parsed.href;
      }
    } catch {
      // Relative URL — prepend base
      if (rawUrl.startsWith('/')) {
        url = `${baseUrl}${rawUrl}`;
      }
    }
  }
  if (!url) return null;

  // Validate URL hostname belongs to allowed set
  try {
    const parsed = new URL(url);
    if (!ALLOWED_JOBSTREET_HOSTS.has(parsed.hostname)) return null;
    url = parsed.href;
  } catch {
    return null;
  }

  const company = (item.branding?.companyName || item.companyName || item.advertiser?.description || fallbackCompany || '').trim();
  const location = (item.location || '').trim();
  const postedAt = toEpochMs(item.listingDate);

  return { title, url, company, location, ...(postedAt != null ? { postedAt } : {}) };
}

/**
 * Build the search URL with query parameters.
 * @param {string} apiUrl
 * @param {object} params
 * @returns {string}
 */
function buildSearchUrl(apiUrl, params) {
  const url = new URL(apiUrl);
  const { siteKey, keywords, location, pageSize, page } = params;
  if (siteKey) url.searchParams.set('siteKey', siteKey);
  if (keywords) url.searchParams.set('keywords', keywords);
  if (location) url.searchParams.set('where', location);
  url.searchParams.set('pageSize', String(pageSize || DEFAULT_PAGE_SIZE));
  url.searchParams.set('page', String(page || 1));
  // Request Solr fields relevant for job listings — narrower than the default
  // response which includes full ad body. Keeps payloads small.
  url.searchParams.set('solrFields', 'id,title,location,listingDate,jobUrl,companyName,branding.companyName,advertiser.description,salary');
  return url.href;
}

/** @type {Provider} */
export default {
  id: 'jobstreet',

  detect(_entry) {
    // Jobstreet is a job board aggregator, not a company ATS.
    // Auto-detection from careers_url is intentionally not supported —
    // use `provider: jobstreet` explicitly in portals.yml.
    return null;
  },

  async fetch(entry, ctx) {
    // ⚠️ The old REST API (chalice-search) was deprecated by SEEK.
    // Jobstreet now uses a GraphQL endpoint at /graphql that needs
    // reverse-engineering. Use WebSearch queries with site:id.jobstreet.com
    // in portals.yml as a temporary Level 3 workaround.
    throw new Error(
      `jobstreet: REST API deprecated. Jobstreet now uses GraphQL at ` +
      `https://id.jobstreet.com/graphql. The provider needs a rewrite. ` +
      `Use WebSearch with site:id.jobstreet.com in portals.yml for now.`
    );
  },
};
