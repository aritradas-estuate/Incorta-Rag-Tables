import { describe, expect, it } from 'vitest'
import { collectPhysicalTables, toSearchableTableRecord } from '../src/incorta/discovery.js'
import { IncortaApiError } from '../src/incorta/client.js'
import type { IncortaSchemaObjectRecord, IncortaSchemaRecord } from '../src/incorta/types.js'

class FakeIncortaClient {
  constructor(
    private readonly schemas: IncortaSchemaRecord[],
    private readonly pages: Record<string, IncortaSchemaObjectRecord[][]>,
    private readonly failures: Record<string, { offset: number; error: Error }> = {},
  ) {}

  async listSchemas() {
    return this.schemas
  }

  async listSchemaObjects(schemaName: string, _limit = 200, offset = 0) {
    const failure = this.failures[schemaName]
    if (failure && failure.offset === offset) {
      throw failure.error
    }
    const pageIndex = Math.floor(offset / 2)
    return this.pages[schemaName]?.[pageIndex] ?? []
  }
}

describe('collectPhysicalTables', () => {
  it('paginates through schema objects and flattens search fields', async () => {
    const client = new FakeIncortaClient(
      [
        { name: 'ERP', type: 'PHYSICAL' },
        { name: 'CRM', type: 'PHYSICAL' },
      ],
      {
        ERP: [
          [
            { schemaName: 'ERP', name: 'SALES_ORDER_LINES', type: 'TABLE', rowsCount: 100 },
            { schemaName: 'ERP', name: 'SALES_ORDER_HEADERS', type: 'TABLE', rowsCount: 40 },
          ],
          [{ schemaName: 'ERP', name: 'SHIPMENTS', type: 'TABLE', rowsCount: 25 }],
        ],
        CRM: [[{ schemaName: 'CRM', name: 'ACCOUNTS', type: 'TABLE', rowsCount: 12 }]],
      },
    )

    const result = await collectPhysicalTables(client as never, {
      pageSize: 2,
      maxPagesPerSchema: 5,
    })

    expect(result.schemaCount).toBe(2)
    expect(result.successfulSchemaCount).toBe(2)
    expect(result.failedSchemaCount).toBe(0)
    expect(result.tableCount).toBe(4)
    expect(result.warnings).toEqual([])
    expect(result.tables[0]).toMatchObject({
      schemaName: 'ERP',
      name: 'SALES_ORDER_LINES',
      normalizedName: 'sales order lines',
      normalizedSchemaName: 'erp',
      qualifiedName: 'ERP.SALES_ORDER_LINES',
    })
  })

  it('respects maxSchemas and maxPagesPerSchema', async () => {
    const client = new FakeIncortaClient(
      [
        { name: 'ERP', type: 'PHYSICAL' },
        { name: 'CRM', type: 'PHYSICAL' },
      ],
      {
        ERP: [
          [
            { schemaName: 'ERP', name: 'ONE', type: 'TABLE' },
            { schemaName: 'ERP', name: 'TWO', type: 'TABLE' },
          ],
          [{ schemaName: 'ERP', name: 'THREE', type: 'TABLE' }],
        ],
        CRM: [[{ schemaName: 'CRM', name: 'FOUR', type: 'TABLE' }]],
      },
    )

    const result = await collectPhysicalTables(client as never, {
      pageSize: 2,
      maxSchemas: 1,
      maxPagesPerSchema: 1,
    })

    expect(result.schemaCount).toBe(1)
    expect(result.successfulSchemaCount).toBe(1)
    expect(result.failedSchemaCount).toBe(0)
    expect(result.tableCount).toBe(2)
    expect(result.tables.map((table) => table.name)).toEqual(['ONE', 'TWO'])
  })

  it('skips a failing schema and records a warning', async () => {
    const client = new FakeIncortaClient(
      [
        { name: 'ERP', type: 'PHYSICAL' },
        { name: 'BROKEN', type: 'PHYSICAL' },
        { name: 'CRM', type: 'PHYSICAL' },
      ],
      {
        ERP: [[{ schemaName: 'ERP', name: 'ONE', type: 'TABLE' }]],
        CRM: [[{ schemaName: 'CRM', name: 'TWO', type: 'TABLE' }]],
      },
      {
        BROKEN: {
          offset: 0,
          error: new IncortaApiError('A general exception has occurred.', 500),
        },
      },
    )

    const result = await collectPhysicalTables(client as never, {
      pageSize: 2,
      maxPagesPerSchema: 5,
    })

    expect(result.schemaCount).toBe(3)
    expect(result.successfulSchemaCount).toBe(2)
    expect(result.failedSchemaCount).toBe(1)
    expect(result.tableCount).toBe(2)
    expect(result.tables.map((table) => table.name)).toEqual(['ONE', 'TWO'])
    expect(result.warnings).toEqual([
      {
        schemaName: 'BROKEN',
        pageNumber: 1,
        offset: 0,
        status: 500,
        message: 'A general exception has occurred.',
      },
    ])
  })

  it('creates searchable records with tokenized qualified names', () => {
    expect(
      toSearchableTableRecord({
        schemaName: 'SAP_ECC',
        name: 'Sales_Order_Lines',
        type: 'TABLE',
      }),
    ).toMatchObject({
      normalizedName: 'sales order lines',
      normalizedSchemaName: 'sap ecc',
      normalizedQualifiedName: 'sap ecc sales order lines',
      tokens: ['sap', 'ecc', 'sales', 'order', 'lines'],
    })
  })
})
