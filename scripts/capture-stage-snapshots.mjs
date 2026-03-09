import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import path from 'node:path'
import process from 'node:process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const PORT = 4173
const DEV_URL = `http://127.0.0.1:${PORT}`
const ROOT_DIR = process.cwd()
const OUT_DIR = path.join(ROOT_DIR, 'assets', 'stages')

const VIEWPORT = {
  width: 2200,
  height: 1400,
}

async function waitForServer(url, timeoutMs = 30000) {
  const startedAt = Date.now()
  let lastError = null

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(url, { redirect: 'manual' })
      if (response.ok || (response.status >= 300 && response.status < 400)) {
        return
      }
      lastError = new Error(`Unexpected status ${response.status}`)
    } catch (error) {
      lastError = error
    }

    await delay(250)
  }

  throw new Error(`Vite dev server did not become ready at ${url}: ${String(lastError)}`)
}

async function setNumberInput(page, selector, value) {
  await page.fill(selector, String(value))
  await page.dispatchEvent(selector, 'change')
  await page.dispatchEvent(selector, 'blur')
}

async function setRangeInput(page, selector, value) {
  await page.$eval(
    selector,
    (element, nextValue) => {
      const input = element
      input.value = String(nextValue)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    },
    value,
  )
}

async function capture(page, fileName) {
  await page.screenshot({
    path: path.join(OUT_DIR, fileName),
    fullPage: true,
    type: 'jpeg',
    quality: 95,
  })
}

async function run() {
  await mkdir(OUT_DIR, { recursive: true })

  const vite = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT_DIR,
    stdio: 'ignore',
  })

  const shutdown = () => {
    if (!vite.killed) {
      vite.kill('SIGTERM')
    }
  }

  process.on('exit', shutdown)
  process.on('SIGINT', () => {
    shutdown()
    process.exit(130)
  })
  process.on('SIGTERM', () => {
    shutdown()
    process.exit(143)
  })

  try {
    await waitForServer(DEV_URL)

    const browser = await chromium.launch({
      executablePath: '/usr/bin/chromium',
      headless: true,
    })

    try {
      const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 2,
      })

      const page = await context.newPage()
      await page.goto(DEV_URL, { waitUntil: 'networkidle' })
      await page.waitForSelector('#engine-canvas')
      await delay(400)

      await capture(page, '01-start-default.jpg')

      await setNumberInput(page, '#piston-count-input', 10)
      await delay(350)
      await capture(page, '02-pistons-10.jpg')

      await page.click('#start-stop-btn')
      await delay(1000)
      await capture(page, '03-restart.jpg')

      await setNumberInput(page, '#piston-count-input', 48)
      await delay(350)
      await capture(page, '04-pistons-48.jpg')

      await setRangeInput(page, '#rpm-slider', 10)
      await delay(350)
      await capture(page, '05-rpm-10.jpg')

      await page.click('#sync-right-btn')
      await delay(350)
      await capture(page, '06-sync-on.jpg')

      await page.click('#max-extension-circles-btn')
      await delay(350)
      await capture(page, '07-max-circles-on.jpg')

      await page.click('#hooks-btn')
      await delay(350)
      await capture(page, '08-hooks-on.jpg')

      await context.close()
    } finally {
      await browser.close()
    }
  } finally {
    shutdown()
  }
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
