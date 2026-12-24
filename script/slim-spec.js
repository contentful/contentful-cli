// Cuts an OpenAPI document down to what script/generate-commands reads, so the
// pinned copy in specs/ stays small and each operation stands alone: every
// reference resolved, the first 2xx response only, and a schema above the cap
// replaced by an open object that records its size. The same document always
// gives the same text, so a refresh with no change upstream gives no diff.

// The order of the methods within a path in the pinned copies.
const METHODS = ['get', 'put', 'post', 'delete', 'patch']
const OPEN = { type: 'object', additionalProperties: {} }

// Resolves each $ref in a node. A cycle becomes an empty schema, because a cut
// is better than an endless tree.
function resolver(root) {
  const lookup = ref =>
    ref
      .slice(2)
      .split('/')
      .reduce(
        (node, key) => node?.[key.replaceAll('~1', '/').replaceAll('~0', '~')],
        root
      )
  let cycles = 0
  const deref = (node, seen = []) => {
    if (Array.isArray(node)) return node.map(n => deref(n, seen))
    if (!node || typeof node !== 'object') return node
    if (typeof node.$ref === 'string') {
      if (seen.includes(node.$ref)) {
        cycles++
        return {}
      }
      return deref(lookup(node.$ref), [...seen, node.$ref])
    }
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [key, deref(value, seen)])
    )
  }
  return { deref, cycles: () => cycles }
}

function slimSpec(spec, cap) {
  const { deref, cycles } = resolver(spec)
  const oversize = []
  const fit = (schema, label) => {
    const resolved = deref(schema)
    const size = JSON.stringify(resolved).length
    if (size <= cap) return resolved
    oversize.push(`${label} (${size} bytes)`)
    return { ...OPEN, 'x-ctfl-oversize': size }
  }
  const schemas = (content, label) =>
    Object.fromEntries(
      Object.entries(content ?? {}).map(([type, c]) => [
        type,
        { schema: fit(c.schema, label) }
      ])
    )
  const paths = {}
  for (const [route, item] of Object.entries(spec.paths)) {
    const out = {}
    const shared = (item.parameters ?? []).map(p => deref(p))
    for (const method of METHODS) {
      const op = item[method]
      if (!op) continue
      const label = op.operationId ?? `${method} ${route}`
      const body = op.requestBody && deref(op.requestBody)
      const ok = Object.entries(op.responses ?? {}).find(([code]) =>
        code.startsWith('2')
      )
      out[method] = {
        ...(op.operationId && { operationId: op.operationId }),
        summary: op.summary,
        ...(op.description && { description: op.description }),
        tags: op.tags,
        ...(op.deprecated && { deprecated: true }),
        parameters: [...shared, ...(op.parameters ?? []).map(p => deref(p))],
        ...(body && {
          requestBody: {
            required: body.required === true,
            content: schemas(body.content, `${label} request`)
          }
        }),
        responses: ok
          ? {
              [ok[0]]: {
                description: ok[1].description,
                content: schemas(ok[1].content, `${label} response`)
              }
            }
          : {}
      }
    }
    paths[route] = out
  }
  const slim = {
    openapi: spec.openapi,
    info: { title: spec.info?.title },
    servers: spec.servers,
    paths
  }
  return { slim, oversize, cycles: cycles() }
}

// One path on each line, so that a change upstream shows as a small diff.
function writeSlim(slim) {
  const head = JSON.stringify({
    openapi: slim.openapi,
    info: slim.info,
    servers: slim.servers
  })
  const lines = Object.entries(slim.paths).map(
    ([route, item]) => `${JSON.stringify(route)}:${JSON.stringify(item)}`
  )
  return `${head.slice(0, -1)},"paths":{\n${lines.join(',\n')}\n}}\n`
}

module.exports = { slimSpec, writeSlim }
