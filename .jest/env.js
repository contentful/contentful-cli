import { tmpdir } from 'os'
import { join } from 'path'
process.env.CONTENTFUL_CONFIG_FILE = join(tmpdir(), '.contentfulrc.json')
// yargs translates help and errors to the host locale; pin it so snapshots and
// message assertions match on any machine
process.env.LC_ALL = 'en_US.UTF-8'
