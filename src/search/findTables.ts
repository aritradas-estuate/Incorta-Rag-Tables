import { collectPhysicalTables, toSearchableTableRecord } from '../incorta/discovery.js'
import type { IncortaClient } from '../incorta/client.js'
import type { IncortaSchemaObjectRecord, TableSearchResult } from '../incorta/types.js'
import { rankTableMatches, type FindTablesOptions } from './fuzzy.js'

export interface FindTablesInput extends FindTablesOptions {
  client?: IncortaClient
  tables?: IncortaSchemaObjectRecord[]
}

export async function findTables(
  query: string,
  input: FindTablesInput,
): Promise<TableSearchResult[]> {
  if (input.tables) {
    return rankTableMatches(input.tables.map(toSearchableTableRecord), query, input)
  }

  if (!input.client) {
    throw new Error('findTables requires either a client or a tables collection.')
  }

  const discovery = await collectPhysicalTables(input.client)
  return rankTableMatches(discovery.tables, query, input)
}
