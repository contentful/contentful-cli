const { getApplicationHeader } = require('./user-agent')
const { getContext } = require('../context')
const { agentFromProxy } = require('./proxy')
const { log } = require('./log')

async function createManagementClient(params) {
  const { createClient } = require('contentful-management')
  params.application = await getApplicationHeader()

  const context = await getContext()
  const { rawProxy, proxy, host, insecure } = context

  const proxyConfig = {}
  if (!rawProxy) {
    const { httpsAgent } = agentFromProxy(proxy)
    proxyConfig.httpsAgent = httpsAgent
  } else {
    proxyConfig.proxy = proxy
  }

  return createClient(
    { ...params, ...proxyConfig, host, insecure },
    { type: 'legacy' }
  )
}

async function createPlainClient(params, defaults = {}) {
  const { createClient } = require('contentful-management')
  const context = await getContext()
  const { rawProxy, proxy, host: contextHost, insecure } = context

  const proxyConfig = {}
  if (!rawProxy) {
    const { httpsAgent } = agentFromProxy(proxy)
    proxyConfig.httpsAgent = httpsAgent
  } else {
    proxyConfig.proxy = proxy
  }

  // Added this to ensure that the host is set correctly, currently we rely on a json file that sets it, this allows us to migrate and pass a flag if set for the migrate option
  const effectiveHost = params.host || contextHost || 'api.contentful.com'
  // Log the final host for debugging purposes if not api.contentful.com
  if (effectiveHost !== 'api.contentful.com') {
    log(`Overriding default host with: ${effectiveHost}`)
  }
  return createClient(
    {
      ...params,
      ...proxyConfig,
      host: effectiveHost,
      insecure,
      application: await getApplicationHeader()
    },
    { type: 'plain', defaults }
  )
}

module.exports = { createManagementClient, createPlainClient }
