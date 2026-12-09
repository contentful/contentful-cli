#!/usr/bin/env node

const args = process.argv.slice(2)

// ponytail: hardcoded strangler-fig route for the one oclif command; derive it
// from dist/lib/oclif/commands.js once more commands move over
if (args[0] === 'organization' && ['list', 'ls'].includes(args[1])) {
  const oclif = require('@oclif/core')
  oclif
    .run(args, __dirname)
    .then(require('@oclif/core/flush'))
    .catch(require('@oclif/core/handle'))
} else {
  require('../dist/lib/cli.js')
}
