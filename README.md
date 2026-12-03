# datacite-research-datasets-doi-mcp

Live DataCite REST API access for scientific dataset discovery, DOI metadata resolution, repository and publisher queries, resource-type filtering, and dataset citation metrics over Model Context Protocol (MCP). R&D teams, biotech researchers, AI data curators, and academic libraries can inspect open-science DOIs with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://datacite-research-datasets-doi-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `search_datasets` | Search DataCite-registered datasets by keyword, publication year, and sort order |
| `get_doi_metadata` | Resolve any DataCite DOI to creators, publisher, license, abstract, subjects, and usage counts |
| `search_by_publisher` | Query datasets and outputs from a specific repository or publisher such as Zenodo or Dryad |
| `search_by_resource_type` | Filter DataCite DOIs by resource type including dataset, software, model, workflow, or datapaper |
| `get_dataset_citations` | Retrieve citation counts, references, views, downloads, and linked citing DOIs for a dataset |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "datacite-research-datasets-doi": {
      "url": "https://datacite-research-datasets-doi-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `api.datacite.org/dois` with a polite `User-Agent` header (`mcpstamp-datacite/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.datacite-research-datasets-doi-mcp) with hosted commercial servers and priority endpoints.
