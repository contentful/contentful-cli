import { ssoExemptUsersCheck } from '../../../../../lib/cmds/organization_cmds/security_checks/sso_exempt_users'
import type { SecurityContext } from '../../../../../lib/cmds/organization_cmds/security_checks/types'

describe('ssoExemptUsersCheck', () => {
  function makeCtx(
    pages: Array<{ items: any[]; total?: number; limit?: number }>,
    shouldThrow = false
  ): SecurityContext {
    let call = 0
    const rawGet = jest.fn().mockImplementation(async (path: string) => {
      if (!path.includes('/organization_memberships'))
        throw new Error('unexpected path')
      if (shouldThrow) throw new Error('network')
      const page = pages[call++] || { items: [] }
      return {
        data: {
          items: page.items,
          total:
            page.total ?? pages.reduce((acc, p) => acc + p.items.length, 0),
          limit: page.limit ?? 100
        }
      }
    })
    return {
      client: { raw: { get: rawGet } } as any,
      organizationId: 'org1',
      userId: 'user1',
      role: 'owner'
    }
  }

  test('passes when no exempt users', async () => {
    const ctx = makeCtx([{ items: [{ isExemptFromRestrictedMode: false }] }])
    const res = await ssoExemptUsersCheck.run(ctx)
    // @ts-ignore
    expect(res.pass).toBe(true)
    // @ts-ignore
    expect(res.data.exemptCount).toBe(0)
  })

  test('fails when exempt user present', async () => {
    const ctx = makeCtx([
      {
        items: [
          {
            isExemptFromRestrictedMode: true,
            sys: { user: { sys: { id: 'u2' } } }
          }
        ]
      }
    ])
    const res = await ssoExemptUsersCheck.run(ctx)
    // @ts-ignore
    expect(res.pass).toBe(false)
    // @ts-ignore
    expect(res.data.exemptCount).toBe(1)
  })

  test('fails on fetch error', async () => {
    const ctx = makeCtx([{ items: [] }], true)
    const res = await ssoExemptUsersCheck.run(ctx)
    // @ts-ignore
    expect(res.pass).toBe(false)
    // @ts-ignore
    expect(res.data.error).toBe('fetch_failed')
  })
})

describe('ssoExemptUsersCheck response shapes', () => {
  const ctxWith = (rawGet: jest.Mock): SecurityContext => ({
    client: { raw: { get: rawGet } } as any,
    organizationId: 'org1',
    userId: 'user1',
    role: 'owner'
  })

  test('reads an unwrapped response and stops once total is reached', async () => {
    const rawGet = jest.fn().mockResolvedValue({
      items: [
        { isExemptFromRestrictedMode: true, user: { sys: { id: 'u1' } } },
        { isExemptFromRestrictedMode: true }
      ],
      total: 2,
      limit: 2
    })
    const res = await ssoExemptUsersCheck.run(ctxWith(rawGet))
    expect(rawGet).toHaveBeenCalledTimes(1)
    expect(rawGet).toHaveBeenCalledWith(
      '/organizations/org1/organization_memberships',
      { params: { limit: 100, skip: 0 } }
    )
    expect(res).toEqual({
      pass: false,
      data: { exemptUserIds: ['u1'], exemptCount: 1 }
    })
  })

  test('passes on an empty response', async () => {
    const rawGet = jest.fn().mockResolvedValue({})
    const res = await ssoExemptUsersCheck.run(ctxWith(rawGet))
    expect(rawGet).toHaveBeenCalledTimes(1)
    expect(res).toEqual({
      pass: true,
      data: { exemptUserIds: [], exemptCount: 0 }
    })
  })

  test('stops on a short page when total is unknown', async () => {
    const rawGet = jest
      .fn()
      .mockResolvedValue({ items: [{ isExemptFromRestrictedMode: false }] })
    const res = await ssoExemptUsersCheck.run(ctxWith(rawGet))
    expect(rawGet).toHaveBeenCalledTimes(1)
    expect(res).toEqual({
      pass: true,
      data: { exemptUserIds: [], exemptCount: 0 }
    })
  })

  test('follows full pages and keeps the first page total', async () => {
    const rawGet = jest
      .fn()
      .mockResolvedValueOnce({
        items: [
          { isExemptFromRestrictedMode: true, user: { sys: { id: 'u1' } } },
          { isExemptFromRestrictedMode: false }
        ],
        total: 3,
        limit: 2
      })
      .mockResolvedValueOnce({
        items: [
          { isExemptFromRestrictedMode: true, user: { sys: { id: 'u3' } } }
        ],
        total: 99,
        limit: 2
      })
    const res = await ssoExemptUsersCheck.run(ctxWith(rawGet))
    expect(rawGet).toHaveBeenCalledTimes(2)
    expect(rawGet).toHaveBeenNthCalledWith(
      2,
      '/organizations/org1/organization_memberships',
      { params: { limit: 100, skip: 2 } }
    )
    expect(res).toEqual({
      pass: false,
      data: { exemptUserIds: ['u1', 'u3'], exemptCount: 2 }
    })
  })
})
