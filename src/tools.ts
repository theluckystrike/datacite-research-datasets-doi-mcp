// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getDatasetCitations,
  getDoiMetadata,
  InputError,
  REPO,
  searchByPublisher,
  searchByResourceType,
  searchDatasets,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'datacite-research-datasets-doi',
  metaDescription:
    'Live DataCite REST API for research dataset discovery, DOI metadata resolution, publisher queries, and citation metrics over MCP.',
  intro:
    'Live DataCite Graph and DOI metadata for scientific datasets, research software, open-science repositories, and dataset citation impact.',
};

export const TOOL_INFO = [
  {
    name: 'search_datasets',
    blurb: 'Search DataCite research datasets by keyword, publication year, and sort order.',
  },
  {
    name: 'get_doi_metadata',
    blurb: 'Resolve any DataCite DOI to full metadata including creators, publisher, license, abstract, and metrics.',
  },
  {
    name: 'search_by_publisher',
    blurb: 'Find datasets and research outputs published by a repository or institution (e.g. Zenodo, Dryad, CERN).',
  },
  {
    name: 'search_by_resource_type',
    blurb: 'Query DataCite DOIs filtered by resource type such as dataset, software, model, workflow, or datapaper.',
  },
  {
    name: 'get_dataset_citations',
    blurb: 'Retrieve citation counts, references, views, downloads, and linked citing DOIs for a dataset.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream DataCite API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'search_datasets',
    {
      title: 'Search DataCite research datasets',
      description: 'Search DataCite-registered datasets by keyword, optional publication year, and sort order.',
      inputSchema: {
        query: z.string().min(2).describe('Search terms (e.g. "climate change", "genomics", "battery degradation").'),
        publication_year: z.number().int().min(1900).max(2100).optional().describe('Optional 4-digit publication year filter.'),
        sort: z.enum(['relevance', '-created', '-updated', 'name']).optional().describe('Optional sort order (default relevance).'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum datasets to return (default 10).'),
      },
      annotations: { title: 'Search DataCite research datasets', ...RO },
    },
    wrap((a: any) => searchDatasets(fetchText, a))
  );

  server.registerTool(
    'get_doi_metadata',
    {
      title: 'Resolve DataCite DOI metadata',
      description: 'Fetch full bibliographic and repository metadata for a DataCite DOI including authors, license, abstract, and usage counts.',
      inputSchema: {
        doi: z.string().min(5).describe('DOI string or doi.org URL (e.g. "10.5281/zenodo.3247631").'),
      },
      annotations: { title: 'Resolve DataCite DOI metadata', ...RO },
    },
    wrap((a: any) => getDoiMetadata(fetchText, a))
  );

  server.registerTool(
    'search_by_publisher',
    {
      title: 'Search DataCite records by publisher',
      description: 'Query datasets and research artifacts deposited under a specific publisher or repository name.',
      inputSchema: {
        publisher: z.string().min(2).describe('Publisher or repository name (e.g. "Zenodo", "Dryad", "figshare").'),
        query: z.string().optional().describe('Optional keyword filter within the publisher catalog.'),
        resource_type: z.string().optional().describe('Optional DataCite resource-type-id (e.g. "dataset", "software").'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum records to return (default 10).'),
      },
      annotations: { title: 'Search DataCite records by publisher', ...RO },
    },
    wrap((a: any) => searchByPublisher(fetchText, a))
  );

  server.registerTool(
    'search_by_resource_type',
    {
      title: 'Search DataCite by resource type',
      description: 'Discover DataCite DOIs filtered by resource type such as dataset, software, model, workflow, collection, or datapaper.',
      inputSchema: {
        resource_type: z.string().min(2).describe('DataCite resource-type-id (e.g. "dataset", "software", "model", "workflow").'),
        query: z.string().optional().describe('Optional keyword query.'),
        publication_year: z.number().int().min(1900).max(2100).optional().describe('Optional 4-digit publication year.'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum records to return (default 10).'),
      },
      annotations: { title: 'Search DataCite by resource type', ...RO },
    },
    wrap((a: any) => searchByResourceType(fetchText, a))
  );

  server.registerTool(
    'get_dataset_citations',
    {
      title: 'Get DataCite dataset citation metrics',
      description: 'Retrieve citation counts, reference counts, views, downloads, time-series breakdowns, and linked citing DOIs.',
      inputSchema: {
        doi: z.string().min(5).describe('DOI string or doi.org URL (e.g. "10.5281/zenodo.3247631").'),
      },
      annotations: { title: 'Get DataCite dataset citation metrics', ...RO },
    },
    wrap((a: any) => getDatasetCitations(fetchText, a))
  );

  return server;
}
