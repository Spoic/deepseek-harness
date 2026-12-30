/**
 * An unknown SSH host key is a confirm in the Host connect dialog. Reject leaves the key untrusted.
 * Accept records it in the DSH known_hosts file and continues to the host's folders. A later connect
 * with the same recorded key does not ask again.
 */
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Browser, Page } from 'playwright'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, it, onTestFailed, onTestFinished } from 'vitest'
import { stringifyEntryYaml } from '@deepseek-ai/cordis-plugin-include'
import { launchWebScaffold, watchConsole, type WebScaffold } from './scaffold.ts'
import { newEnglishPage, saveFailureShot } from './support.ts'

const INSTALL_ANCHORS = [
  fileURLToPath(new URL('../../../packages/experimental/client-ui-exec-host/package.json', import.meta.url)),
  fileURLToPath(new URL('../../../packages/experimental/exec-host-ssh/package.json', import.meta.url)),
]

const SSH_EXEC_HOST = 'SSH build machine'
const FAKE_OPENSSH = fileURLToPath(new URL('../../../packages/experimental/exec-host-ssh/tests/fixtures/fake-openssh.ts', import.meta.url))
const HOSTS = 'Add a folder on another machine'
const CONFIRM = `Trust the SSH host key of ${SSH_EXEC_HOST}?`

describe.skipIf(process.platform === 'win32')('web e2e: unknown SSH host key confirm', () => {
  let world: string | undefined
  let fingerprint: string
  let scaffold: WebScaffold
  let browser: Browser

  beforeAll(async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'dsh-web-e2e-exec-host-confirm-')))
    world = root
    const knownHostsFile = join(root, 'known_hosts')
    const state = join(root, 'fake-ssh.json')
    const keyBase64 = Buffer.alloc(32, 1).toString('base64')
    fingerprint = `SHA256:${createHash('sha256').update(Buffer.from(keyBase64, 'base64')).digest('base64').replace(/=+$/, '')}`
    await writeFile(knownHostsFile, '')
    await mkdir(join(root, 'home-project'), { recursive: true })
    await writeFile(state, JSON.stringify({
      hostname: 'build.example', port: '22', userKnownHosts: knownHostsFile,
      keyType: 'ssh-ed25519', keyBase64, home: root,
    }))
    const node = join(root, 'node')
    await writeFile(node, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} "$@"\n`, { mode: 0o755 })
    const overlay = join(root, 'exec-host.overlay.yml')
    await writeFile(overlay, stringifyEntryYaml([{
      insert: [
        { id: 'exec-host', name: '@deepseek-ai/dsh-exec-host' },
        { id: 'exec-host-ssh', name: '@deepseek-ai/dsh-exec-host-ssh', config: {
          host: 'build.example', displayName: SSH_EXEC_HOST, node,
          ssh: [process.execPath, FAKE_OPENSSH, 'ssh', state],
          sshKeygen: [process.execPath, FAKE_OPENSSH, 'keygen', state],
        } },
        { id: 'exec-host-policy', name: '@deepseek-ai/dsh-exec-host-policy' },
        { id: 'client-ui-exec-host', name: '@deepseek-ai/dsh-client-ui-exec-host', config: { workspaces: join(root, 'workspaces') } },
      ],
    }]))
    scaffold = await launchWebScaffold({ extraOverlayPath: overlay, extraInstallAnchors: INSTALL_ANCHORS })
    browser = await chromium.launch()
  }, 120_000)

  afterAll(async () => {
    await browser?.close()
    await scaffold?.close()
    if (world !== undefined) await rm(world, { recursive: true, force: true })
  })

  it('asks to trust an unknown host key, leaves Reject untrusted, and continues after Accept', async () => {
    const page: Page = await newEnglishPage(browser)
    onTestFinished(() => page.close())
    onTestFailed(() => saveFailureShot(page, 'web-e2e-exec-host-host-key-confirm'))
    const tripwire = watchConsole(page)
    await page.goto(scaffold.authenticatedUrl)
    const action = page.locator('[data-sidebar-workspace-header]').getByRole('button', { name: HOSTS, exact: true })
    await action.waitFor({ timeout: 30_000 })
    const confirm = page.getByRole('dialog', { name: CONFIRM, exact: true })
    const failed = page.getByRole('dialog', { name: `Couldn’t connect to ${SSH_EXEC_HOST}`, exact: true })
    const folders = page.getByRole('dialog', { name: `Select a folder on ${SSH_EXEC_HOST}`, exact: true })
    const recorded = join(scaffold.harnessHome, 'state', 'exec-host-ssh', 'known_hosts')

    await action.click()
    await confirm.waitFor({ timeout: 30_000 })
    expect(await confirm.textContent()).toContain('build.example:22')
    expect(await confirm.textContent()).toContain(`ED25519 ${fingerprint}`)
    await confirm.getByRole('button', { name: 'Reject', exact: true }).click()
    await failed.getByRole('alert').waitFor({ timeout: 15_000 })
    expect(await failed.getByRole('alert').textContent()).toContain(`The SSH host key for ${SSH_EXEC_HOST} is untrusted`)
    await expect.poll(async () => {
      try {
        return await readFile(recorded, 'utf8')
      } catch (error) {
        // Reject must not create the DSH known_hosts file.
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return ''
        throw error
      }
    }).toBe('')

    await failed.getByRole('button', { name: 'Retry', exact: true }).click()
    await confirm.waitFor({ timeout: 30_000 })
    await confirm.getByRole('button', { name: 'Accept', exact: true }).click()
    await folders.getByRole('button', { name: 'Home', exact: true }).waitFor({ timeout: 30_000 })
    expect(await readFile(recorded, 'utf8')).toContain('build.example ssh-ed25519')
    await folders.getByRole('button', { name: 'Cancel', exact: true }).click()
    await folders.waitFor({ state: 'detached' })

    await action.click()
    await folders.getByRole('button', { name: 'Home', exact: true }).waitFor({ timeout: 30_000 })
    expect(await confirm.count()).toBe(0)
    expect(tripwire.pageErrors).toEqual([])
  })
})
