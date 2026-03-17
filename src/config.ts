import type { IncortaConnectionConfig } from './incorta/types.js'

export interface EnvReader {
  [key: string]: string | undefined
}

function requireEnv(env: EnvReader, key: string) {
  const value = env[key]?.trim()
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`)
  }

  return value
}

export function readIncortaConfig(env: EnvReader = process.env): IncortaConnectionConfig {
  return {
    baseUrl: requireEnv(env, 'INCORTA_BASE_URL'),
    tenantName: requireEnv(env, 'INCORTA_TENANT'),
    accessToken: requireEnv(env, 'INCORTA_TOKEN'),
  }
}
