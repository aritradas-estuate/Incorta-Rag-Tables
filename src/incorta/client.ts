import type {
  IncortaConnectionConfig,
  IncortaSchemaObjectRecord,
  IncortaSchemaRecord,
} from './types.js'

export class IncortaApiError extends Error {
  readonly status: number
  readonly responseBody: string

  constructor(message: string, status: number, responseBody = '') {
    super(message)
    this.name = 'IncortaApiError'
    this.status = status
    this.responseBody = responseBody
  }
}

type SchemaType = 'ALL' | 'BUSINESS' | 'PHYSICAL'

type SchemaListPayload =
  | any[]
  | {
      schemasDetails?: any[]
    }

type SchemaObjectListPayload =
  | any[]
  | {
      objectsDetails?: any[]
      tablesDetails?: any[]
      schemaObjects?: any[]
    }

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, '')
}

function toNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }

  return undefined
}

export function buildIncortaEndpoint(baseUrl: string, tenantName: string, path: string) {
  return `${normalizeBaseUrl(baseUrl)}/incorta/api/v2/${tenantName}${path}`
}

export class IncortaClient {
  private readonly accessToken: string
  private readonly baseUrl: string
  private readonly tenantName: string

  constructor(options: IncortaConnectionConfig) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl)
    this.tenantName = options.tenantName
    this.accessToken = options.accessToken
  }

  private normalizeErrorMessage(responseBody: string) {
    const trimmed = responseBody.trim()
    if (!trimmed) {
      return 'Incorta API request failed.'
    }

    try {
      const parsed = JSON.parse(trimmed) as { message?: unknown }
      if (typeof parsed.message === 'string' && parsed.message.trim()) {
        return parsed.message.trim()
      }
    } catch {
      // Fall back to the raw body when the error is not JSON.
    }

    return trimmed
  }

  private async fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(buildIncortaEndpoint(this.baseUrl, this.tenantName, path), {
      ...init,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })

    if (!response.ok) {
      const responseBody = await response.text()
      throw new IncortaApiError(
        this.normalizeErrorMessage(responseBody),
        response.status,
        responseBody,
      )
    }

    return (await response.json()) as T
  }

  async listSchemas(schemaType: SchemaType = 'ALL'): Promise<IncortaSchemaRecord[]> {
    const payload = await this.fetchJson<SchemaListPayload>(`/schema/list?schemaType=${schemaType}`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    const schemas = Array.isArray(payload) ? payload : payload.schemasDetails ?? []

    return schemas.map(
      (schema): IncortaSchemaRecord => ({
        name: schema.name ?? schema.schemaName ?? 'Unknown',
        type: schema.type ?? schema.schemaType ?? (schemaType === 'PHYSICAL' ? 'PHYSICAL' : 'BUSINESS'),
      }),
    )
  }

  async listSchemaObjects(
    schemaName: string,
    limit = 200,
    offset = 0,
  ): Promise<IncortaSchemaObjectRecord[]> {
    const payload = await this.fetchJson<SchemaObjectListPayload>(
      `/schema/${encodeURIComponent(schemaName)}/list?limit=${limit}&offset=${offset}`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    )
    const objects = Array.isArray(payload)
      ? payload
      : payload.objectsDetails ?? payload.tablesDetails ?? payload.schemaObjects ?? []

    return objects.map(
      (item): IncortaSchemaObjectRecord => ({
        schemaName,
        name: item.name ?? item.tableName ?? item.objectName ?? 'Unknown object',
        type: item.type ?? item.objectType ?? item.kind ?? 'UNKNOWN',
        subType: item.subType ?? item.objectSubType ?? item.subtype,
        rowsCount: toNumber(item.rowsCount ?? item.rowCount ?? item.numberOfRows),
      }),
    )
  }

  async testConnection() {
    const schemas = await this.listSchemas('PHYSICAL')
    return {
      ok: true,
      schemaCount: schemas.length,
    }
  }
}
