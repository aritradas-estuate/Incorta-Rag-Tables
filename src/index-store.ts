import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { IncortaSchemaObjectRecord, SearchableTableRecord } from './incorta/types.js'
import { toSearchableTableRecord } from './incorta/discovery.js'

export interface TableIndexFile {
  generatedAt: string
  tableCount: number
  tables: IncortaSchemaObjectRecord[]
}

export async function saveTableIndex(path: string, tables: IncortaSchemaObjectRecord[]) {
  const payload: TableIndexFile = {
    generatedAt: new Date().toISOString(),
    tableCount: tables.length,
    tables,
  }

  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(payload, null, 2) + '\n', 'utf8')
}

export async function loadTableIndex(path: string): Promise<SearchableTableRecord[]> {
  const raw = await readFile(path, 'utf8')
  const parsed = JSON.parse(raw) as TableIndexFile
  return parsed.tables.map(toSearchableTableRecord)
}
