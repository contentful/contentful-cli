const logging = require('../../utils/log')
const { handleAsyncError: handle } = require('../../utils/async')
const { proxyObjectToString } = require('../../utils/proxy')
const emojic = require('emojic')
const { getApplicationHeader } = require('../../utils/user-agent')
const { getHeadersFromOption } = require('../../utils/headers')
const { copyright } = require('../../utils/copyright')
const { logFeedbackNudge } = require('../feedback')

module.exports.command = 'export'

module.exports.desc = 'export a space data to a json file'

module.exports.builder = function (yargs) {
  return yargs
    .option('space-id', {
      describe: 'ID of Space with source data',
      type: 'string'
    })
    .option('environment-id', {
      describe: 'ID of Environment with source data',
      type: 'string'
    })
    .option('management-token', {
      alias: 'mt',
      describe: 'Contentful management API token',
      type: 'string'
    })
    .option('delivery-token', {
      alias: 'dt',
      describe: 'Contentful delivery API token',
      type: 'string'
    })
    .option('export-dir', {
      describe:
        'Defines the path for storing the export json file (default path is the current directory)',
      type: 'string'
    })
    .option('include-drafts', {
      describe: 'Include drafts in the exported entries',
      type: 'boolean',
      default: false
    })
    .option('skip-content-model', {
      describe: 'Skip exporting content models',
      type: 'boolean',
      default: false
    })
    .option('skip-content', {
      describe: 'Skip exporting assets and entries',
      type: 'boolean',
      default: false
    })
    .option('skip-roles', {
      describe: 'Skip exporting roles and permissions',
      type: 'boolean',
      default: false
    })
    .option('skip-tags', {
      describe: 'Skip exporting tags',
      type: 'boolean',
      default: false
    })
    .option('skip-webhooks', {
      describe: 'Skip exporting webhooks',
      type: 'boolean',
      default: false
    })
    .option('strip-tags', {
      describe: 'Untag assets and entries',
      type: 'boolean',
      default: false
    })
    .option('content-only', {
      describe: 'only export entries and assets',
      type: 'boolean',
      default: false
    })
    .option('download-assets', {
      describe: 'With this flags assets will also be downloaded',
      type: 'boolean'
    })
    .option('max-allowed-limit', {
      describe: 'How many items per page per request',
      type: 'number',
      default: 1000
    })
    .option('host', {
      describe: 'Management API host',
      type: 'string'
    })
    .option('host-delivery', {
      describe: 'Delivery API host',
      type: 'string'
    })
    .option('proxy', {
      describe:
        'Proxy configuration in HTTP auth format: [http|https]://host:port or [http|https]://user:password@host:port',
      type: 'string'
    })
    .option('include-archived', {
      describe: 'Include archived entries in the exported entries',
      type: 'boolean',
      default: false
    })
    .option('include-experience-orchestration', {
      describe:
        'Include Experience Orchestration entities (Components, Experience Templates, Data Assemblies, Experience Fragments, Experiences, Design Tokens). Requires exo_m1 entitlement on the source space.',
      type: 'boolean',
      default: true
    })
    .option('raw-proxy', {
      describe:
        'Pass proxy config to Axios instead of creating a custom httpsAgent',
      type: 'boolean'
    })
    .option('error-log-file', {
      describe: 'Full path to the error log file',
      type: 'string'
    })
    .option('query-entries', {
      describe: 'Exports only entries that matches these queries',
      type: 'array'
    })
    .option('query-assets', {
      describe: 'Exports only assets that matches these queries',
      type: 'array'
    })
    .option('content-file', {
      describe: 'The filename for the exported data',
      type: 'string'
    })
    .option('save-file', {
      describe: 'Save the export as a json file',
      type: 'boolean',
      default: true
    })
    .option('use-verbose-renderer', {
      describe:
        'Display progress in new lines instead of displaying a busy spinner and the status in the same line. Useful for CI.',
      type: 'boolean',
      default: false
    })
    .option('timeout', {
      describe: 'Timeout in milliseconds for API calls',
      type: 'number',
      default: 20000
    })
    .option('retry-limit', {
      describe: 'How many times to retry before an operation fails',
      type: 'number',
      default: 10
    })
    .option('header', {
      alias: 'H',
      type: 'string',
      describe: 'Pass an additional HTTP Header'
    })
    .option('skip-editor-interfaces', {
      describe: 'Skip exporting editor interfaces',
      type: 'boolean',
      default: false
    })
    .config(
      'config',
      'An optional configuration JSON file containing all the options for a single run'
    )
    .epilog(copyright)
}

const exportSpace = async argv => {
  const {
    context,
    feature = 'space-export',
    includeExperienceOrchestration
  } = argv
  const {
    managementToken,
    activeSpaceId,
    activeEnvironmentId,
    host,
    proxy,
    rawProxy
  } = context

  const options = {
    ...argv,
    spaceId: activeSpaceId,
    environmentId: activeEnvironmentId,
    includeExperienceOrchestration,
    managementApplication: await getApplicationHeader(),
    managementFeature: feature,
    managementToken,
    host,
    headers: getHeadersFromOption(argv.header)
  }

  if (proxy) {
    // contentful-import and contentful-export
    // expect a string for the proxy config
    // and create agents from it
    if (typeof proxy !== 'string') {
      options.proxy = proxyObjectToString(proxy)
    } else {
      options.proxy = proxy
    }

    options.rawProxy = rawProxy
  }

  const runContentfulExport = require('contentful-export')
  const exportResult = await runContentfulExport(options)
  logging.success(`${emojic.sparkles} Done`)

  logFeedbackNudge()
  return exportResult
}
module.exports.exportSpace = exportSpace
module.exports.handler = handle(exportSpace)
