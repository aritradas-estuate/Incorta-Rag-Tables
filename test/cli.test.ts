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
})
