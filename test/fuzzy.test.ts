import { describe, expect, it } from 'vitest'
import { toSearchableTableRecord } from '../src/incorta/discovery.js'
import { rankTableMatches } from '../src/search/fuzzy.js'

const fixtures = [
  toSearchableTableRecord({
    schemaName: 'ERP',
    name: 'SALES_ORDER_LINES',
    type: 'TABLE',
    rowsCount: 100,
  }),
  toSearchableTableRecord({
    schemaName: 'ERP',
    name: 'SALES_ORDER_HEADERS',
    type: 'TABLE',
    rowsCount: 20,
  }),
  toSearchableTableRecord({
    schemaName: 'FINANCE',
    name: 'AR_INVOICES',
    type: 'TABLE',
    rowsCount: 200,
  }),
  toSearchableTableRecord({
    schemaName: 'SALES',
    name: 'ORDER_LINES',
    type: 'TABLE',
    rowsCount: 180,
  }),
]

describe('rankTableMatches', () => {
  it('prioritizes exact table name matches', () => {
    const results = rankTableMatches(fixtures, 'sales_order_lines')
    expect(results[0]).toMatchObject({
      tableName: 'SALES_ORDER_LINES',
      matchReason: 'exact-name',
    })
  })

  it('supports prefix matches', () => {
    const results = rankTableMatches(fixtures, 'sales order')
    expect(results[0]?.tableName).toBe('SALES_ORDER_HEADERS')
    expect(results[1]?.tableName).toBe('SALES_ORDER_LINES')
  })

  it('normalizes underscores and case differences', () => {
    const results = rankTableMatches(fixtures, 'Sales Order Lines')
    expect(results[0]?.tableName).toBe('SALES_ORDER_LINES')
  })

  it('falls back to edit distance for typos', () => {
    const results = rankTableMatches(fixtures, 'sales orde lins')
    expect(results[0]?.tableName).toBe('SALES_ORDER_LINES')
  })

  it('uses schema name as a tie-break when scores match', () => {
    const results = rankTableMatches(fixtures, 'order lines')
    expect(results[0]?.schemaName).toBe('SALES')
    expect(results[1]?.schemaName).toBe('ERP')
  })

  it('returns stable ordering for identical matches', () => {
    const duplicateFixtures = [
      toSearchableTableRecord({ schemaName: 'B', name: 'X', type: 'TABLE' }),
      toSearchableTableRecord({ schemaName: 'A', name: 'X', type: 'TABLE' }),
    ]

    const results = rankTableMatches(duplicateFixtures, 'x')
    expect(results.map((result) => result.schemaName)).toEqual(['A', 'B'])
  })
})
