const telemetryCommands = [
  'telemetry enable',
  'telemetry disable',
  'telemetry status'
]

module.exports = {
  telemetryCommands,
  noAuthNeeded: [
    'config add',
    'config list',
    'config remove',
    'init',
    'login',
    'feedback',
    ...telemetryCommands
  ],
  noSpaceIdNeeded: [
    'config add',
    'config list',
    'config remove',
    'init',
    'logout',
    'login',
    'feedback',
    'organization list',
    'organization export',
    'organization taxonomy-transform',
    'organization taxonomy-export',
    'organization import',
    'organization sec-check',
    'space create',
    'space list',
    'space use',
    ...telemetryCommands
  ]
}
