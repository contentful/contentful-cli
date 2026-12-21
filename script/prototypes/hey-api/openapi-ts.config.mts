import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { $, defineConfig, definePluginConfig } from '@hey-api/openapi-ts'

const specs = [
  {
    input: 'cma.yaml',
    sha256: '298581b9584780dbf9600ac7265828e9cf7511d808315d7370c75c55256cb697',
    output: 'filtered-cma'
  },
  {
    input: 'experience-public.json',
    sha256: '103d8eabc2937df65698901134890376630a878da2e929e0275176c8bda6851d',
    output: 'filtered'
  },
  {
    input: 'destinations-management.yaml',
    sha256: '0bb91e6c3a062ea020a19826ade7ea4a7046c76118aa12024694863552ae1118',
    output: 'filtered-destinations'
  },
  {
    input: 'scim.yaml',
    sha256: '9c43c860fe5bcce17015d12afabf7d5aa32ef93e70973280b8bce03c3a4762f9',
    output: 'filtered-scim'
  },
  {
    input: 'user-management.yaml',
    sha256: 'f955d705b106a8ee2d848aa74d91ad03341f7798da7d26e4576eaba88c1140c5',
    output: 'filtered-user-management'
  }
]

const cliMetadata = definePluginConfig({
  name: 'cli-metadata',
  config: {},
  handler: ({ plugin }) => {
    const operations: ReturnType<typeof $.object>[] = []

    plugin.forEach('operation', ({ operation }) => {
      const { id, method, path, parameters, body, summary, tags } = operation
      const params = $.object()

      for (const location of ['cookie', 'header', 'path', 'query'] as const) {
        const group = parameters?.[location]
        if (!group) continue
        params.prop(
          location,
          $.array(
            ...Object.values(group).map(parameter => $.literal(parameter.name))
          )
        )
      }

      operations.push(
        $.object()
          .prop('id', $.literal(id))
          .prop('method', $.literal(method))
          .prop('path', $.literal(path))
          .prop('group', $.literal(tags?.[0] ?? 'other'))
          .prop('summary', $.literal(summary ?? ''))
          .prop('mediaType', $.literal(body?.mediaType ?? ''))
          .prop('requiredBody', $.literal(body?.required === true))
          .prop('parameters', params)
      )
    })

    plugin.node(
      $.const(plugin.symbol('operations'))
        .export()
        .assign($.array(...operations))
    )
  }
})

export default defineConfig(
  specs.map(({ input, sha256, output }) => {
    const actualHash = createHash('sha256')
      .update(readFileSync(input))
      .digest('hex')
    if (actualHash !== sha256) {
      throw new Error(`Expected the pinned ${input}, got ${actualHash}`)
    }

    return {
      input,
      output,
      plugins: [
        '@hey-api/client-fetch',
        '@hey-api/typescript',
        '@hey-api/sdk',
        cliMetadata()
      ]
    }
  })
)
