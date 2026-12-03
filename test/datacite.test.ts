import { describe, expect, it } from 'vitest';
import {
  getDatasetCitations,
  getDoiMetadata,
  InputError,
  searchByPublisher,
  searchByResourceType,
  searchDatasets,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const SAMPLE_RECORD = {
  id: '10.5281/zenodo.3247631',
  attributes: {
    doi: '10.5281/zenodo.3247631',
    titles: [{ title: 'Functional traits of tree species in old-growth forest' }],
    creators: [{ name: 'Smith, Jane' }],
    publisher: 'Zenodo',
    publicationYear: 2019,
    types: { resourceTypeGeneral: 'Dataset' },
    url: 'https://zenodo.org/record/3247631',
    descriptions: [{ description: 'Field measurements of canopy species.', descriptionType: 'Abstract' }],
    subjects: [{ subject: 'Ecology' }],
    rightsList: [{ rightsIdentifier: 'cc-by-4.0' }],
    citationCount: 3,
    referenceCount: 2,
    viewCount: 24,
    downloadCount: 11,
    citationsOverTime: [{ year: '2021', total: 2 }],
  },
  relationships: {
    citations: { data: [{ id: '10.1000/citing1', type: 'dois' }] },
    references: { data: [{ id: '10.1000/ref1', type: 'dois' }] },
    client: { data: { id: 'cern.zenodo' } },
  },
};

const LIST_JSON = JSON.stringify({
  data: [SAMPLE_RECORD],
  meta: { total: 42 },
});

const SINGLE_JSON = JSON.stringify({
  data: SAMPLE_RECORD,
});

const mockFetch: FetchText = async (url) => {
  if (url.includes('/dois/10.5281/zenodo.3247631')) return SINGLE_JSON;
  if (url.includes('/dois?')) return LIST_JSON;
  throw new Error('HTTP 404');
};

describe('datacite-research-datasets-doi-mcp', () => {
  it('registers all 5 tools', () => {
    expect(TOOL_INFO).toHaveLength(5);
  });

  it('searches datasets with resource-type-id=dataset', async () => {
    const res = await searchDatasets(mockFetch, { query: 'forest' });
    expect(res.total_matches).toBe(42);
    expect((res.datasets as Array<{ doi: string }>)[0].doi).toBe('10.5281/zenodo.3247631');
    expect(res.source).toContain('resource-type-id=dataset');
  });

  it('rejects short dataset search query', async () => {
    await expect(searchDatasets(mockFetch, { query: 'a' })).rejects.toThrow(InputError);
  });

  it('resolves DOI metadata and strips doi.org prefix', async () => {
    const res = await getDoiMetadata(mockFetch, { doi: 'https://doi.org/10.5281/zenodo.3247631' });
    expect(res.doi).toBe('10.5281/zenodo.3247631');
    expect(res.publisher).toBe('Zenodo');
    expect(res.client_id).toBe('cern.zenodo');
  });

  it('rejects malformed DOI', async () => {
    await expect(getDoiMetadata(mockFetch, { doi: 'not-a-doi' })).rejects.toThrow(InputError);
  });

  it('searches records by publisher', async () => {
    const res = await searchByPublisher(mockFetch, { publisher: 'Zenodo', query: 'forest' });
    expect(res.total_matches).toBe(42);
    expect(res.source).toContain('publisher');
  });

  it('rejects empty publisher filter', async () => {
    await expect(searchByPublisher(mockFetch, { publisher: 'a' })).rejects.toThrow(InputError);
  });

  it('searches by resource type', async () => {
    const res = await searchByResourceType(mockFetch, { resource_type: 'software', query: 'ml' });
    expect(res.resource_type).toBe('software');
    expect(res.source).toContain('resource-type-id=software');
  });

  it('rejects invalid resource type', async () => {
    await expect(searchByResourceType(mockFetch, { resource_type: 'bad type!' })).rejects.toThrow(InputError);
  });

  it('returns dataset citations, views, downloads, and linked DOIs', async () => {
    const res = await getDatasetCitations(mockFetch, { doi: '10.5281/zenodo.3247631' });
    expect(res.citation_count).toBe(3);
    expect(res.download_count).toBe(11);
    expect(res.citing_dois).toEqual(['10.1000/citing1']);
    expect(res.reference_dois).toEqual(['10.1000/ref1']);
  });

  it('normalizes future MCP protocol version headers cleanly', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    expect(normalizeProtocolVersion(req).headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
