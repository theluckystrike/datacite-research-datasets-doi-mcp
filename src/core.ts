import type { FetchText } from './types.js';

export const REPO = 'datacite-research-datasets-doi-mcp';
export const BASE_URL = 'https://api.datacite.org/dois';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

interface DataCiteRecord {
  id: string;
  attributes?: {
    doi?: string;
    titles?: Array<{ title?: string }>;
    creators?: Array<{ name?: string; givenName?: string; familyName?: string }>;
    publisher?: string | { name?: string };
    publicationYear?: number;
    types?: { resourceTypeGeneral?: string; resourceType?: string };
    url?: string;
    descriptions?: Array<{ description?: string; descriptionType?: string }>;
    subjects?: Array<{ subject?: string }>;
    rightsList?: Array<{ rights?: string; rightsIdentifier?: string }>;
    citationCount?: number;
    referenceCount?: number;
    viewCount?: number;
    downloadCount?: number;
    citationsOverTime?: Array<{ year: string; total: number }>;
    viewsOverTime?: Array<{ yearMonth: string; total: number }>;
    downloadsOverTime?: Array<{ yearMonth: string; total: number }>;
    version?: string;
    language?: string;
    created?: string;
    updated?: string;
  };
  relationships?: {
    citations?: { data?: Array<{ id: string; type: string }> };
    references?: { data?: Array<{ id: string; type: string }> };
    client?: { data?: { id: string } };
  };
}

function normalizeDoi(doi: string): string {
  const clean = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  if (!/^10\.\d{4,9}\/\S+$/.test(clean)) {
    throw new InputError(`Invalid DOI "${doi}". Expected format like "10.5281/zenodo.3247631".`);
  }
  return clean;
}

function extractPublisher(pub?: string | { name?: string }): string | null {
  if (!pub) return null;
  if (typeof pub === 'string') return pub;
  return pub.name ?? null;
}

function summarizeRecord(rec: DataCiteRecord) {
  const a = rec.attributes ?? {};
  const title = a.titles?.[0]?.title ?? '(untitled)';
  const creators = (a.creators ?? [])
    .slice(0, 8)
    .map((c) => c.name || [c.givenName, c.familyName].filter(Boolean).join(' '))
    .filter(Boolean);
  return {
    doi: a.doi ?? rec.id,
    title,
    creators,
    publisher: extractPublisher(a.publisher),
    publication_year: a.publicationYear ?? null,
    resource_type: a.types?.resourceTypeGeneral ?? a.types?.resourceType ?? null,
    url: a.url ?? null,
    citation_count: a.citationCount ?? 0,
    reference_count: a.referenceCount ?? 0,
    view_count: a.viewCount ?? 0,
    download_count: a.downloadCount ?? 0,
    rights: (a.rightsList ?? []).map((r) => r.rightsIdentifier || r.rights).filter(Boolean),
  };
}

export async function searchDatasets(
  fetchText: FetchText,
  args: { query: string; publication_year?: number; sort?: 'relevance' | '-created' | '-updated' | 'name'; limit?: number }
): Promise<Record<string, unknown> & { summary: string }> {
  const q = args.query.trim();
  if (q.length < 2) throw new InputError('query must be at least 2 characters.');
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 50);
  const params = new URLSearchParams({
    query: q,
    'resource-type-id': 'dataset',
    'page[size]': String(limit),
  });
  if (args.publication_year) params.set('published', String(args.publication_year));
  if (args.sort) params.set('sort', args.sort);

  const url = `${BASE_URL}?${params.toString()}`;
  const raw = await fetchText(url, { cacheTtl: 1800 });
  const parsed = JSON.parse(raw) as { data?: DataCiteRecord[]; meta?: { total?: number } };
  const rows = (parsed.data ?? []).map(summarizeRecord);
  const total = parsed.meta?.total ?? rows.length;

  return {
    summary: `Found ${total.toLocaleString('en-US')} DataCite datasets matching "${q}" (returning ${rows.length}).`,
    query: q,
    total_matches: total,
    datasets: rows,
    source: url,
  };
}

export async function getDoiMetadata(
  fetchText: FetchText,
  args: { doi: string }
): Promise<Record<string, unknown> & { summary: string }> {
  const doi = normalizeDoi(args.doi);
  const url = `${BASE_URL}/${encodeURI(doi)}`;
  const raw = await fetchText(url, { cacheTtl: 3600 });
  const parsed = JSON.parse(raw) as { data?: DataCiteRecord };
  if (!parsed.data) throw new InputError(`DOI "${doi}" not found in DataCite.`);
  const base = summarizeRecord(parsed.data);
  const a = parsed.data.attributes ?? {};
  const abstract = a.descriptions?.[0]?.description?.slice(0, 800) ?? null;
  const subjects = (a.subjects ?? []).slice(0, 15).map((s) => s.subject).filter(Boolean);

  return {
    summary: `${base.doi}: "${base.title}" (${base.publisher ?? 'unknown publisher'}, ${base.publication_year ?? 'n/a'}, ${base.resource_type ?? 'unknown type'}, ${base.citation_count} citations).`,
    ...base,
    version: a.version ?? null,
    language: a.language ?? null,
    abstract,
    subjects,
    client_id: parsed.data.relationships?.client?.data?.id ?? null,
    created: a.created ?? null,
    updated: a.updated ?? null,
    source: url,
  };
}

export async function searchByPublisher(
  fetchText: FetchText,
  args: { publisher: string; query?: string; resource_type?: string; limit?: number }
): Promise<Record<string, unknown> & { summary: string }> {
  const pub = args.publisher.trim();
  if (pub.length < 2) throw new InputError('publisher must be at least 2 characters (e.g. "Zenodo", "Dryad", "CERN").');
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 50);
  const qExpr = args.query?.trim()
    ? `publisher:"${pub.replace(/"/g, '')}" AND (${args.query.trim()})`
    : `publisher:"${pub.replace(/"/g, '')}"`;

  const params = new URLSearchParams({
    query: qExpr,
    'page[size]': String(limit),
  });
  if (args.resource_type) params.set('resource-type-id', args.resource_type.trim().toLowerCase());

  const url = `${BASE_URL}?${params.toString()}`;
  const raw = await fetchText(url, { cacheTtl: 1800 });
  const parsed = JSON.parse(raw) as { data?: DataCiteRecord[]; meta?: { total?: number } };
  const rows = (parsed.data ?? []).map(summarizeRecord);
  const total = parsed.meta?.total ?? rows.length;

  return {
    summary: `Found ${total.toLocaleString('en-US')} DataCite records from publisher "${pub}" (returning ${rows.length}).`,
    publisher: pub,
    total_matches: total,
    records: rows,
    source: url,
  };
}

export async function searchByResourceType(
  fetchText: FetchText,
  args: { resource_type: string; query?: string; publication_year?: number; limit?: number }
): Promise<Record<string, unknown> & { summary: string }> {
  const rt = args.resource_type.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,40}$/.test(rt)) {
    throw new InputError(`Invalid resource_type "${args.resource_type}". Examples: "dataset", "software", "text", "model", "workflow".`);
  }
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 50);
  const params = new URLSearchParams({
    'resource-type-id': rt,
    'page[size]': String(limit),
  });
  if (args.query?.trim()) params.set('query', args.query.trim());
  if (args.publication_year) params.set('published', String(args.publication_year));

  const url = `${BASE_URL}?${params.toString()}`;
  const raw = await fetchText(url, { cacheTtl: 1800 });
  const parsed = JSON.parse(raw) as { data?: DataCiteRecord[]; meta?: { total?: number } };
  const rows = (parsed.data ?? []).map(summarizeRecord);
  const total = parsed.meta?.total ?? rows.length;

  return {
    summary: `Found ${total.toLocaleString('en-US')} DataCite "${rt}" records${args.query ? ` matching "${args.query.trim()}"` : ''} (returning ${rows.length}).`,
    resource_type: rt,
    total_matches: total,
    records: rows,
    source: url,
  };
}

export async function getDatasetCitations(
  fetchText: FetchText,
  args: { doi: string }
): Promise<Record<string, unknown> & { summary: string }> {
  const doi = normalizeDoi(args.doi);
  const url = `${BASE_URL}/${encodeURI(doi)}`;
  const raw = await fetchText(url, { cacheTtl: 3600 });
  const parsed = JSON.parse(raw) as { data?: DataCiteRecord };
  if (!parsed.data) throw new InputError(`DOI "${doi}" not found in DataCite.`);
  const a = parsed.data.attributes ?? {};
  const rel = parsed.data.relationships ?? {};
  const citingDois = (rel.citations?.data ?? []).map((x) => x.id);
  const referenceDois = (rel.references?.data ?? []).map((x) => x.id);

  return {
    summary: `DOI ${doi} metrics: ${a.citationCount ?? 0} citations, ${a.referenceCount ?? 0} references, ${a.viewCount ?? 0} views, ${a.downloadCount ?? 0} downloads.`,
    doi,
    title: a.titles?.[0]?.title ?? null,
    publisher: extractPublisher(a.publisher),
    publication_year: a.publicationYear ?? null,
    citation_count: a.citationCount ?? 0,
    reference_count: a.referenceCount ?? 0,
    view_count: a.viewCount ?? 0,
    download_count: a.downloadCount ?? 0,
    citations_over_time: a.citationsOverTime ?? [],
    views_over_time: a.viewsOverTime ?? [],
    downloads_over_time: a.downloadsOverTime ?? [],
    citing_dois: citingDois,
    reference_dois: referenceDois,
    source: url,
  };
}
