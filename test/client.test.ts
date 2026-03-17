import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildIncortaEndpoint, IncortaClient } from '../src/incorta/client.js'

describe('IncortaClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('normalizes the base URL and appends tenant-scoped API paths', () => {
    expect(
      buildIncortaEndpoint('https://demo.incorta.com/', 'default', '/schema/list'),
    ).toBe('https://demo.incorta.com/incorta/api/v2/default/schema/list')
  })

  it('parses schema list responses returned in the schemasDetails envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          total: 2,
          schemasDetails: [
            { schemaName: 'Finance', schemaType: 'BUSINESS' },
            { name: 'Ops', type: 'PHYSICAL' },
          ],
        }),
      }),
    )

    const client = new IncortaClient({
      baseUrl: 'https://demo.incorta.com',
      tenantName: 'default',
      accessToken: 'token-value-123',
    })

    await expect(client.listSchemas('ALL')).resolves.toEqual([
      { name: 'Finance', type: 'BUSINESS' },
      { name: 'Ops', type: 'PHYSICAL' },
    ])
  })

  it('parses schema objects from the objectsDetails envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          objectsDetails: [
            {
              objectName: 'SALES_ORDER_LINES',
              objectType: 'TABLE',
              objectSubType: 'physical',
              rowsCount: '12500',
            },
          ],
        }),
      }),
    )

    const client = new IncortaClient({
      baseUrl: 'https://demo.incorta.com',
      tenantName: 'default',
      accessToken: 'token-value-123',
    })

    await expect(client.listSchemaObjects('SAPECC_GL', 100, 200)).resolves.toEqual([
      {
        schemaName: 'SAPECC_GL',
        name: 'SALES_ORDER_LINES',
        type: 'TABLE',
        subType: 'physical',
        rowsCount: 12500,
      },
    ])
  })

  it('parses schema objects from the tablesDetails envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          tablesDetails: [
            {
              tableName: 'AR_INVOICES',
              type: 'TABLE',
              subtype: 'physical',
              rowCount: 350,
            },
          ],
        }),
      }),
    )

    const client = new IncortaClient({
      baseUrl: 'https://demo.incorta.com',
      tenantName: 'default',
      accessToken: 'token-value-123',
    })

    await expect(client.listSchemaObjects('FINANCE')).resolves.toEqual([
      {
        schemaName: 'FINANCE',
        name: 'AR_INVOICES',
        type: 'TABLE',
        subType: 'physical',
        rowsCount: 350,
      },
    ])
  })
})
