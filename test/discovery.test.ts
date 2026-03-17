import { describe, expect, it } from 'vitest'
import { collectPhysicalTables, toSearchableTableRecord } from '../src/incorta/discovery.js'
import type { IncortaSchemaObjectRecord, IncortaSchemaRecord } from '../src/incorta/types.js'

class FakeIncortaClient {
  constructor(
    private readonly schemas: IncortaSchemaRecord[],
    private readonly pages: Record<string, IncortaSchemaObjectRecord[][]>,
  ) {}

  async listSchemas() {
    return this.schemas
  }

  async listSchemaObjects(schemaName: string, _limit = 200, offset = 0) {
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
    expect(result.tableCount).toBe(4)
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
    expect(result.tableCount).toBe(2)
    expect(result.tables.map((table) => table.name)).toEqual(['ONE', 'TWO'])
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
