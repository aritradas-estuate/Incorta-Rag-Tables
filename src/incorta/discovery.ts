import type { IncortaSchemaObjectRecord, SearchableTableRecord } from './types.js'
import { IncortaApiError, IncortaClient } from './client.js'

export interface CollectPhysicalTablesOptions {
  maxSchemas?: number
  pageSize?: number
  maxPagesPerSchema?: number
}

export interface CollectPhysicalTablesResult {
  schemaCount: number
  successfulSchemaCount: number
  failedSchemaCount: number
  tableCount: number
  tables: SearchableTableRecord[]
  warnings: CollectPhysicalTablesWarning[]
}

export interface CollectPhysicalTablesWarning {
  schemaName: string
  pageNumber: number
  offset: number
  status?: number
  message: string
}

export function normalizeSearchValue(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function tokenizeSearchValue(value: string) {
  const normalized = normalizeSearchValue(value)
  return normalized ? normalized.split(' ') : []
}

export function toSearchableTableRecord(record: IncortaSchemaObjectRecord): SearchableTableRecord {
  const qualifiedName = `${record.schemaName}.${record.name}`
  return {
    ...record,
    qualifiedName,
    normalizedName: normalizeSearchValue(record.name),
    normalizedSchemaName: normalizeSearchValue(record.schemaName),
    normalizedQualifiedName: normalizeSearchValue(qualifiedName),
    tokens: tokenizeSearchValue(`${record.schemaName} ${record.name}`),
  }
}

export async function collectPhysicalTables(
  client: IncortaClient,
  options: CollectPhysicalTablesOptions = {},
): Promise<CollectPhysicalTablesResult> {
  const pageSize = options.pageSize ?? 200
  const maxSchemas = options.maxSchemas ?? Number.POSITIVE_INFINITY
  const maxPagesPerSchema = options.maxPagesPerSchema ?? 10
  const schemas = (await client.listSchemas('PHYSICAL')).slice(0, maxSchemas)
  const objects: SearchableTableRecord[] = []
  const warnings: CollectPhysicalTablesWarning[] = []
  let successfulSchemaCount = 0

  for (const schema of schemas) {
    let offset = 0
    let schemaFailed = false

    for (let pageNumber = 0; pageNumber < maxPagesPerSchema; pageNumber += 1) {
      try {
        const page = await client.listSchemaObjects(schema.name, pageSize, offset)
        objects.push(...page.map(toSearchableTableRecord))

        if (page.length < pageSize) {
          break
        }

        offset += pageSize
      } catch (error) {
        schemaFailed = true
        warnings.push({
          schemaName: schema.name,
          pageNumber: pageNumber + 1,
          offset,
          status: error instanceof IncortaApiError ? error.status : undefined,
          message: error instanceof Error ? error.message : String(error),
        })
        break
      }
    }

    if (!schemaFailed) {
      successfulSchemaCount += 1
    }
  }

  return {
    schemaCount: schemas.length,
    successfulSchemaCount,
    failedSchemaCount: warnings.length,
    tableCount: objects.length,
    tables: objects,
    warnings,
  }
}
