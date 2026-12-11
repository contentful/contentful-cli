const { execFileSync } = require('child_process')

module.exports = {
  prepare: async (_, { cwd }) => {
    execFileSync('npm', ['run', 'prepublishOnly'], {
      cwd,
      stdio: 'inherit'
    })
  }
}
