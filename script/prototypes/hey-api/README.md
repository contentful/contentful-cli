# Standalone Contentful API CLI prototype

This prototype turns five OpenAPI specs for `api.contentful.com` into a CLI. Hey API generates the TypeScript clients and operation metadata without an endpoint allowlist. A single dispatcher groups commands by API and the first OpenAPI tag, then calls the generated function. It does not use the existing `contentful` commands, saved login, or configuration.

## Run the prototype

From the repository root, use Node 24 and a GitHub CLI session with access to `contentful/contentful-docs`:

```sh
cd script/prototypes/hey-api
npm ci --ignore-scripts
curl -fsSL 'https://contentful.docs.buildwithfern.com/developers/docs/openapi/experience-management-api.json' -o experience-public.json
for api in cma scim user-management; do
  gh api -H 'Accept: application/vnd.github.raw+json' \
    "repos/contentful/api-specs/contents/specs/$api/$api.yaml?ref=26b10ec10b77d8e2e7b022bfb95e956e6cece8d4" \
    > "$api.yaml"
done
gh api -H 'Accept: application/vnd.github.raw+json' \
  'repos/contentful/contentful-docs/contents/fern/apis/destinations-management/destinations-management.yaml?ref=a53415627ba1b162477019cd3a3dcd5428d36331' \
  > destinations-management.yaml
npm test
```

The GitHub downloads use fixed revisions. If the Experience Management URL changes, use a copy of the spec pinned in [PR #3399](https://github.com/contentful/contentful-cli/blob/7b048a976326896c7d73ac0cd37d4a332c9b4768/specs/specs.lock.json) that matches the hash in `openapi-ts.config.mts`. The smoke test uses simulated HTTP responses and does not need an API token.

## Find an operation

Each level has help. The group lists the generated action names and the HTTP method and path behind each one:

```sh
npm run api -- --help
npm run api -- cma --help
npm run api -- cma spaces --help
npm run api -- cma spaces get-spaces-by-space-id --help
```

To make a request, set `CONTENTFUL_MANAGEMENT_TOKEN` to a bearer token accepted by the selected API. Use a SCIM token for SCIM. Then run a read-only command:

```sh
node compiled/cli.cjs cma spaces get-spaces --query '{"limit":5}'
node compiled/cli.cjs experience experiences list-experiences \
  --space-id YOUR_SPACE --environment-id YOUR_ENVIRONMENT \
  --headers '{"X-Contentful-Enable-Alpha-Feature":"new-exo-entity-types"}'
```

Use named flags for path parameters. Use JSON objects for `--query` and `--headers`, with keys as they appear in the spec. Use `--body-file` for the request body, or `--body-file -` for standard input. The CLI reads the body as JSON unless the spec declares `application/octet-stream`, in which case it sends the bytes. Write actions send requests directly. They do not prompt or offer a dry run.

## Coverage and limits

| API group         | Generated operations |
| ----------------- | -------------------: |
| `cma`             |                  323 |
| `experience`      |                   94 |
| `destinations`    |                   21 |
| `scim`            |                   11 |
| `user-management` |                   38 |

The 487 commands represent 481 distinct HTTP method and path pairs. Some routes appear in more than one spec, so the prototype keeps those commands in their respective API groups. This count does not establish that these specs cover the whole host or that all declared operations work live. The CLI does not try to correct spec gaps. For example, the Experience Management spec omits the required body marker and the optional version header for experience upsert. The [service route contract](https://github.com/contentful/assemblies/blob/main/libs/experiences-management-api-contract/src/experience.ts#L904) describes both. Pass the header explicitly when the API calls for it.

The tests make sure that every generated command name is unique and points to a generated function. They exercise representative requests and do not contact the live API. To inspect the generated clients directly, look for `sdk.gen.ts` and `cli-metadata.gen.ts` in each `filtered*` output directory.

## Likely follow-up work

The goal is one command tree for `api.contentful.com`. Users do not need to know which OpenAPI file describes an operation.

1. Combine the generated command lists without combining the source specs. Compare the request and response schemas for the six routes shared by CMA and User Management before choosing one command per route. Keep each operation's base path and authentication requirements, including `/scim/v2` and the SCIM token.
2. Use short, consistent names such as `spaces list` and `spaces get --space-id …`. Generate names from the resource and operation, then use explicit overrides for exceptions. Fail generation if two distinct operations get the same name. Keep `upsert` where the API offers one create-or-update operation.
3. Compare the combined route list with the documented API. Record missing routes and incorrect spec details, then fix the source specs where possible. Test representative reads and writes in a test space before claiming live coverage.
