import { describe, expect, it, vi } from 'vitest'
import { runCli } from '../src/cli.js'

function createIo() {
  const stdout = { log: vi.fn() }
  const stderr = { error: vi.fn() }
  return { stdout, stderr }
}

describe('runCli', () => {
  it('reports missing environment variables for live commands', async () => {
    const io = createIo()
    const exitCode = await runCli(['test-connection'], {
      env: {},
      ...io,
    })

    expect(exitCode).toBe(1)
    expect(io.stderr.error).toHaveBeenCalledWith('Missing required environment variable: INCORTA_BASE_URL')
  })

  it('runs a successful test-connection command', async () => {
    const io = createIo()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          schemasDetails: [{ schemaName: 'ERP', schemaType: 'PHYSICAL' }],
        }),
      }),
    )

    const exitCode = await runCli(['test-connection'], {
      env: {
        INCORTA_BASE_URL: 'https://demo.incorta.com',
        INCORTA_TENANT: 'default',
        INCORTA_TOKEN: 'token-1234567890',
      },
      ...io,
    })

    expect(exitCode).toBe(0)
    expect(io.stdout.log).toHaveBeenCalledWith('Connection ok. Physical schemas visible: 1')
    vi.unstubAllGlobals()
  })

  it('prints find-tables results from a cached index file', async () => {
    const io = createIo()
    vi.mock('node:fs/promises', async () => {
      const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
      return {
        ...actual,
        readFile: vi.fn().mockResolvedValue(
          JSON.stringify({
            generatedAt: '2026-03-17T00:00:00.000Z',
            tableCount: 2,
            tables: [
              { schemaName: 'ERP', name: 'SALES_ORDER_LINES', type: 'TABLE', rowsCount: 100 },
              { schemaName: 'ERP', name: 'SHIPMENTS', type: 'TABLE', rowsCount: 40 },
            ],
          }),
        ),
      }
    })

    const exitCode = await runCli(
      ['find-tables', 'sales', 'order', '--index-file', './tmp/incorta-index.json', '--limit', '1'],
      {
        env: {},
        ...io,
      },
    )

    expect(exitCode).toBe(0)
    expect(io.stdout.log).toHaveBeenCalledTimes(1)
    expect(String(io.stdout.log.mock.calls[0]?.[0])).toContain('SALES_ORDER_LINES')
    vi.resetModules()
  })

  it('prints a summary and warnings for partial index success', async () => {
    const io = createIo()
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            schemasDetails: [
              { schemaName: 'GOOD', schemaType: 'PHYSICAL' },
              { schemaName: 'BROKEN', schemaType: 'PHYSICAL' },
            ],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            objectsDetails: [{ objectName: 'ORDERS', objectType: 'TABLE' }],
          }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          text: async () => JSON.stringify({ message: 'A general exception has occurred.' }),
        }),
    )

    const exitCode = await runCli(['index-tables'], {
      env: {
        INCORTA_BASE_URL: 'https://demo.incorta.com',
        INCORTA_TENANT: 'default',
        INCORTA_TOKEN: 'token-1234567890',
      },
      ...io,
    })

    expect(exitCode).toBe(0)
    expect(io.stdout.log).toHaveBeenCalledWith(
      'Indexed 1 objects across 1 successful schemas. Visible schemas: 2. Failed schemas: 1.',
    )
    expect(io.stderr.error).toHaveBeenCalledWith('Schema warnings:')
    expect(String(io.stderr.error.mock.calls[1]?.[0])).toContain('BROKEN')
    vi.unstubAllGlobals()
  })

  it('returns a non-zero exit code when all schema collections fail', async () => {
    const io = createIo()
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            schemasDetails: [{ schemaName: 'BROKEN', schemaType: 'PHYSICAL' }],
          }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          text: async () => JSON.stringify({ message: 'A general exception has occurred.' }),
        }),
    )

    const exitCode = await runCli(['index-tables'], {
      env: {
        INCORTA_BASE_URL: 'https://demo.incorta.com',
        INCORTA_TENANT: 'default',
        INCORTA_TOKEN: 'token-1234567890',
      },
      ...io,
    })

    expect(exitCode).toBe(1)
    expect(io.stdout.log).toHaveBeenCalledWith(
      'Indexed 0 objects across 0 successful schemas. Visible schemas: 1. Failed schemas: 1.',
    )
    vi.unstubAllGlobals()
  })

  it('supports json output for index-tables', async () => {
    const io = createIo()
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            schemasDetails: [{ schemaName: 'ERP', schemaType: 'PHYSICAL' }],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            objectsDetails: [{ objectName: 'ORDERS', objectType: 'TABLE' }],
          }),
        }),
    )

    const exitCode = await runCli(['index-tables', '--json'], {
      env: {
        INCORTA_BASE_URL: 'https://demo.incorta.com',
        INCORTA_TENANT: 'default',
        INCORTA_TOKEN: 'token-1234567890',
      },
      ...io,
    })

    expect(exitCode).toBe(0)
    expect(String(io.stdout.log.mock.calls[0]?.[0])).toContain('"successfulSchemaCount": 1')
    expect(io.stderr.error).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
