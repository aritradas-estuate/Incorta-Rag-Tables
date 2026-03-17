import { pathToFileURL } from 'node:url'
import { readIncortaConfig } from './config.js'
import { IncortaClient } from './incorta/client.js'
import {
  collectPhysicalTables,
  type CollectPhysicalTablesResult,
} from './incorta/discovery.js'
import { loadTableIndex, saveTableIndex } from './index-store.js'
import { findTables } from './search/findTables.js'

export interface CliIo {
  env?: NodeJS.ProcessEnv
  stdout?: Pick<Console, 'log'>
  stderr?: Pick<Console, 'error'>
}

function printUsage(stderr: Pick<Console, 'error'>) {
  stderr.error(
    [
      'Usage:',
      '  incorta-rag test-connection',
      '  incorta-rag index-tables [--out <path>] [--json]',
      '  incorta-rag find-tables <query> [--limit <n>] [--index-file <path>]',
    ].join('\n'),
  )
}

function readFlag(argv: string[], flag: string) {
  const index = argv.indexOf(flag)
  if (index === -1) {
    return undefined
  }

  return argv[index + 1]
}

function removeFlags(argv: string[], flags: string[]) {
  const filtered: string[] = []
  for (let index = 0; index < argv.length; index += 1) {
    if (flags.includes(argv[index]!)) {
      index += 1
      continue
    }
    filtered.push(argv[index]!)
  }
  return filtered
}

function printIndexSummary(
  stdout: Pick<Console, 'log'>,
  stderr: Pick<Console, 'error'>,
  result: CollectPhysicalTablesResult,
  outPath?: string,
) {
  const summary = [
    `Indexed ${result.tableCount} objects across ${result.successfulSchemaCount} successful schemas.`,
    `Visible schemas: ${result.schemaCount}.`,
    `Failed schemas: ${result.failedSchemaCount}.`,
    outPath ? `Index file: ${outPath}.` : '',
  ]
    .filter(Boolean)
    .join(' ')

  stdout.log(summary)

  if (result.warnings.length === 0) {
    return
  }

  const previewCount = Math.min(result.warnings.length, 10)
  stderr.error('Schema warnings:')
  for (const warning of result.warnings.slice(0, previewCount)) {
    const statusLabel = warning.status ? ` (HTTP ${warning.status})` : ''
    stderr.error(
      `- ${warning.schemaName} page ${warning.pageNumber} offset ${warning.offset}${statusLabel}: ${warning.message}`,
    )
  }

  if (result.warnings.length > previewCount) {
    stderr.error(`- ${result.warnings.length - previewCount} additional warnings not shown.`)
  }
}

export async function runCli(argv: string[], io: CliIo = {}) {
  const stdout = io.stdout ?? console
  const stderr = io.stderr ?? console
  const env = io.env ?? process.env
  const [command, ...rest] = argv

  if (!command) {
    printUsage(stderr)
    return 1
  }

  try {
    if (command === 'test-connection') {
      const client = new IncortaClient(readIncortaConfig(env))
      const result = await client.testConnection()
      stdout.log(`Connection ok. Physical schemas visible: ${result.schemaCount}`)
      return 0
    }

    if (command === 'index-tables') {
      const outPath = readFlag(rest, '--out')
      const jsonOutput = rest.includes('--json')
      const client = new IncortaClient(readIncortaConfig(env))
      const result = await collectPhysicalTables(client)

      if (outPath) {
        await saveTableIndex(outPath, result.tables)
      }

      if (jsonOutput) {
        stdout.log(JSON.stringify(result, null, 2))
      } else {
        printIndexSummary(stdout, stderr, result, outPath)
      }

      return result.successfulSchemaCount > 0 ? 0 : 1
    }

    if (command === 'find-tables') {
      const limitValue = readFlag(rest, '--limit')
      const indexFile = readFlag(rest, '--index-file')
      const positional = removeFlags(rest, ['--limit', '--index-file'])
      const query = positional.join(' ').trim()

      if (!query) {
        throw new Error('find-tables requires a search query.')
      }

      const limit = limitValue ? Number(limitValue) : 10
      if (!Number.isFinite(limit) || limit <= 0) {
        throw new Error('The --limit flag must be a positive number.')
      }

      const results = indexFile
        ? await findTables(query, { limit, tables: await loadTableIndex(indexFile) })
        : await findTables(query, {
            limit,
            client: new IncortaClient(readIncortaConfig(env)),
          })

      stdout.log(JSON.stringify(results, null, 2))
      return 0
    }

    if (command === 'help' || command === '--help' || command === '-h') {
      printUsage(stderr)
      return 0
    }

    throw new Error(`Unknown command: ${command}`)
  } catch (error) {
    stderr.error(error instanceof Error ? error.message : String(error))
    return 1
  }
}

async function maybeRunCli() {
  const entryPath = process.argv[1]
  if (!entryPath) {
    return
  }

  if (import.meta.url === pathToFileURL(entryPath).href) {
    const exitCode = await runCli(process.argv.slice(2))
    process.exitCode = exitCode
  }
}

void maybeRunCli()
