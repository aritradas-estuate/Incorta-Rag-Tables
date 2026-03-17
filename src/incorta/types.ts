export interface IncortaConnectionConfig {
  baseUrl: string
  tenantName: string
  accessToken: string
}

export interface IncortaSchemaRecord {
  name: string
  type: 'PHYSICAL' | 'BUSINESS'
}

export interface IncortaSchemaObjectRecord {
  schemaName: string
  name: string
  type: string
  subType?: string
  rowsCount?: number
}

export interface SearchableTableRecord extends IncortaSchemaObjectRecord {
  qualifiedName: string
  normalizedName: string
  normalizedSchemaName: string
  normalizedQualifiedName: string
  tokens: string[]
}

export interface TableSearchResult {
  score: number
  matchReason: string
  schemaName: string
  tableName: string
  type: string
  subType?: string
  rowsCount?: number
  qualifiedName: string
}
