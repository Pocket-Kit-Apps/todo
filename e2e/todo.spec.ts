import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { dueStatus, formatISODate, nextDueDate, whenParts } from '../src/dates.ts'

function iso(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return formatISODate(date)
}

async function addTask(page: Page, title: string) {
  await page.getByLabel('Add a task').fill(title)
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByTestId('task-row').filter({ hasText: title })).toBeVisible()
  await expect.poll(() => taskIsStored(page, title)).toBe(true)
}

async function taskIsStored(page: Page, title: string): Promise<boolean> {
  return page.evaluate(async (taskTitle) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('todo')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tasks = await new Promise<{ title: string }[]>((resolve, reject) => {
      const request = db.transaction('tasks', 'readonly').objectStore('tasks').getAll()
      request.onsuccess = () => resolve(request.result as { title: string }[])
      request.onerror = () => reject(request.error)
    })
    db.close()
    return tasks.some((task) => task.title === taskTitle)
  }, title)
}

async function openTask(page: Page, title: string) {
  await page.getByRole('button', { name: new RegExp(`^${title}\\b`) }).click()
  await expect(page.getByRole('heading', { name: 'Edit task' })).toBeVisible()
}

async function storedSortMode(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('todo')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const mode = await new Promise<string>((resolve, reject) => {
      const request = db.transaction('meta', 'readonly').objectStore('meta').get('settings')
      request.onsuccess = () => resolve(request.result?.sortMode ?? '')
      request.onerror = () => reject(request.error)
    })
    db.close()
    return mode
  })
}

async function titles(page: Page): Promise<Array<string | null>> {
  return page.getByTestId('task-row').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-task-title')))
}

async function touchDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const client = await page.context().newCDPSession(page)
  const point = (x: number, y: number) => [
    { x: Math.round(x), y: Math.round(y), id: 1, radiusX: 12, radiusY: 12, force: 1 },
  ]
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from.x, from.y) })
  await page.waitForTimeout(50)
  const steps = 20
  for (let step = 1; step <= steps; step += 1) {
    const x = from.x + ((to.x - from.x) * step) / steps
    const y = from.y + ((to.y - from.y) * step) / steps
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x, y) })
    await page.waitForTimeout(16)
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await client.detach()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/todo/')
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()
})

test('touch drag reorders tasks and the order survives reload', async ({ page }) => {
  await addTask(page, 'Eggs')
  await addTask(page, 'Milk')
  await addTask(page, 'Bread')
  expect(await titles(page)).toEqual(['Eggs', 'Milk', 'Bread'])

  const handle = await page.getByRole('button', { name: 'Reorder Bread' }).boundingBox()
  const first = await page.getByTestId('task-row').first().boundingBox()
  if (!handle || !first) throw new Error('Could not measure the drag handle')
  await touchDrag(
    page,
    { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 },
    { x: handle.x + handle.width / 2, y: first.y + 12 },
  )

  await expect.poll(() => titles(page)).toEqual(['Bread', 'Eggs', 'Milk'])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()
  await expect.poll(() => titles(page)).toEqual(['Bread', 'Eggs', 'Milk'])
})

test('a touch on the task title scrolls and does not reorder', async ({ page }) => {
  for (let index = 1; index <= 12; index += 1) await addTask(page, `Item ${index}`)
  const before = await titles(page)
  const scroller = page.getByTestId('task-scroller')
  const start = await scroller.evaluate((element) => element.scrollTop)
  const row = await page.getByTestId('task-row').nth(3).boundingBox()
  if (!row) throw new Error('Could not measure a task row')
  await touchDrag(page, { x: row.x + 36, y: row.y + row.height / 2 }, { x: row.x + 36, y: row.y - 260 })
  expect(await titles(page)).toEqual(before)
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(start + 40)
})

test('due dates are marked, and the due-soon window is a saved setting', async ({ page }) => {
  await addTask(page, 'Late bill')
  await addTask(page, 'Today task')
  await addTask(page, 'Soon task')
  await addTask(page, 'Later task')

  await openTask(page, 'Late bill')
  await page.locator('#task-date').fill(iso(-1))
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Today task')
  await page.locator('#task-date').fill(iso(0))
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Soon task')
  await page.locator('#task-date').fill(iso(2))
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Later task')
  await page.locator('#task-date').fill(iso(6))
  await page.getByRole('button', { name: 'Done' }).click()

  const row = (title: string) => page.getByTestId('task-row').filter({ hasText: title })
  await expect(row('Late bill')).toHaveAttribute('data-status', 'overdue')
  await expect(row('Today task')).toHaveAttribute('data-status', 'today')
  await expect(row('Soon task')).toHaveAttribute('data-status', 'soon')
  await expect(row('Later task')).toHaveAttribute('data-status', 'later')
  await expect(row('Late bill')).toContainText('Overdue')
  await expect(row('Today task')).toContainText('Today')
  await expect(row('Soon task')).toContainText('Soon')

  const colors = await page.evaluate(() => {
    const read = (title: string) => {
      const element = [...document.querySelectorAll<HTMLElement>('[data-testid="task-row"]')].find((row) =>
        row.dataset.taskTitle === title,
      )
      return element ? getComputedStyle(element).backgroundColor : ''
    }
    return { late: read('Late bill'), today: read('Today task'), soon: read('Soon task'), later: read('Later task') }
  })
  expect(new Set(Object.values(colors)).size).toBe(4)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Off' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(row('Soon task')).toHaveAttribute('data-status', 'later')
  await expect(row('Today task')).toHaveAttribute('data-status', 'today')
  await expect(row('Late bill')).toHaveAttribute('data-status', 'overdue')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: '7 days ahead' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(row('Later task')).toHaveAttribute('data-status', 'soon')
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('radio', { name: '7 days ahead' })).toBeChecked()
})

test('completing a repeating task adds the next one', async ({ page }) => {
  await addTask(page, 'Vitamins')
  await openTask(page, 'Vitamins')
  await page.locator('#task-date').fill(iso(0))
  await page.getByRole('radio', { name: 'Daily' }).check()
  await expect(page.getByText('When you check this off')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Complete Vitamins' }).click()
  await expect(page.getByText(/Next one is due/)).toBeVisible()
  const daily = nextDueDate(iso(0), { kind: 'daily' }, new Date())
  const dailyParts = whenParts(daily, null, new Date(), dueStatus(daily, null, new Date(), 2))
  await expect(page.getByTestId('task-row')).toHaveCount(1)
  await expect(page.getByTestId('task-row')).toContainText(dailyParts.detail || dailyParts.pill || 'Tomorrow')

  await page.getByRole('button', { name: /Completed/ }).click()
  await expect(page.getByRole('heading', { name: 'Completed' })).toBeVisible()
  await expect(page.locator('.done-row').getByText('Vitamins')).toBeVisible()
  await page.getByRole('button', { name: 'Restore' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('task-row')).toHaveCount(2)

  await addTask(page, 'Plant')
  await openTask(page, 'Plant')
  await page.locator('#task-date').fill(iso(0))
  await page.getByRole('radio', { name: 'Every N days' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Complete Plant' }).click()
  const every = nextDueDate(iso(0), { kind: 'everyN', interval: 3 }, new Date())
  const everyParts = whenParts(every, null, new Date(), dueStatus(every, null, new Date(), 2))
  await expect(page.getByTestId('task-row').filter({ hasText: 'Plant' })).toContainText(everyParts.detail)
})

test('lists can be created, renamed, switched, and deleted', async ({ page }) => {
  await addTask(page, 'Sample item')
  await page.getByRole('button', { name: 'Lists' }).click()
  await page.getByLabel('New list name').fill('Errands')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('heading', { name: 'Errands' })).toBeVisible()
  await addTask(page, 'Stamps')
  await page.getByRole('tab', { name: 'Tasks' }).click()
  await expect(page.getByText('Sample item')).toBeVisible()
  await expect(page.getByText('Stamps')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Errands' }).click()
  await expect(page.getByText('Stamps')).toBeVisible()

  await page.getByRole('button', { name: 'Lists' }).click()
  await page.getByRole('button', { name: 'Rename Errands' }).click()
  await page.getByLabel('Rename Errands').fill('Later')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('heading', { name: 'Later' })).toBeVisible()

  await page.getByRole('button', { name: 'Lists' }).click()
  await page.getByRole('button', { name: 'Delete Later' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  const remaining = page.getByRole('button', { name: /^Delete / })
  await expect(remaining).toHaveCount(1)
  await expect(remaining).toBeDisabled()
})

test('export and import restore tasks, order, and the due-soon setting', async ({ page }) => {
  await addTask(page, 'Passport')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: '7 days ahead' }).check()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const download = await downloadPromise
  const file = await download.path()
  if (!file) throw new Error('The backup file was not downloaded')
  const json = JSON.parse(readFileSync(file, 'utf8')) as { settings: { dueSoonDays: number }; tasks: { title: string }[] }
  expect(json.settings.dueSoonDays).toBe(7)
  expect(json.tasks.some((task) => task.title === 'Passport')).toBe(true)

  await page.getByRole('radio', { name: '1 day ahead' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Passport')
  await page.getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByTestId('task-row').filter({ hasText: 'Passport' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByTestId('import-file').setInputFiles(file)
  await page.getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByTestId('task-row').filter({ hasText: 'Passport' })).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('radio', { name: '7 days ahead' })).toBeChecked()
})

test('due-date sort does not rewrite manual order', async ({ page }) => {
  await addTask(page, 'First')
  await addTask(page, 'Second')
  await openTask(page, 'First')
  await page.locator('#task-date').fill(iso(10))
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Second')
  await page.locator('#task-date').fill(iso(-2))
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Due date' }).click()
  await expect(page.getByText('Dragging is paused')).toBeVisible()
  expect(await titles(page)).toEqual(['Second', 'First'])
  await expect(page.getByTestId('task-handle')).toHaveCount(0)
  await page.getByRole('button', { name: 'Manual' }).click()
  expect(await titles(page)).toEqual(['First', 'Second'])
  await expect.poll(() => storedSortMode(page)).toBe('manual')
  await page.reload()
  expect(await titles(page)).toEqual(['First', 'Second'])
})

test('the built app is installable and works offline at /todo/', async ({ page }) => {
  const html = await page.content()
  expect(html).toContain('/todo/assets/')
  expect(html).not.toContain('src="/assets/')
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href')
    const response = await fetch(String(href))
    return { href, type: response.headers.get('content-type'), body: await response.json() }
  })
  const manifestPath = await page.evaluate(
    () => new URL(document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? '', location.href).pathname,
  )
  expect(manifestPath).toBe('/todo/manifest.webmanifest')
  expect(manifest.type).toContain('manifest')
  expect(manifest.body).toMatchObject({
    id: '/todo/',
    start_url: '/todo/',
    scope: '/todo/',
    display: 'standalone',
  })
  for (const icon of manifest.body.icons as { src: string }[]) {
    expect((await page.request.get(icon.src)).status()).toBe(200)
  }

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe('http://127.0.0.1:47341/todo/')
  const client = await page.context().newCDPSession(page)
  const installability = await client.send('Page.getInstallabilityErrors')
  const blocking = installability.installabilityErrors.filter((error) => error.errorId !== 'in-incognito')
  expect(blocking).toEqual([])

  await addTask(page, 'Feed the cat')
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()
  await expect(page.getByText('Feed the cat')).toBeVisible()
  await addTask(page, 'Offline note')
  await page.reload()
  await expect(page.getByText('Feed the cat')).toBeVisible()
  await expect(page.getByText('Offline note')).toBeVisible()
})

test('screenshots of the main screens', async ({ page }) => {
  mkdirSync('/opt/cursor/artifacts', { recursive: true })
  await addTask(page, 'Pay rent')
  await addTask(page, 'Call dentist')
  await addTask(page, 'Pack bag')
  await addTask(page, 'Book flights')
  await addTask(page, 'Buy milk')
  await openTask(page, 'Pay rent')
  await page.locator('#task-date').fill(iso(-2))
  await page.getByRole('radio', { name: 'Monthly' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Call dentist')
  await page.locator('#task-date').fill(iso(0))
  await page.locator('#task-time').fill('16:30')
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Pack bag')
  await page.locator('#task-date').fill(iso(2))
  await page.getByRole('button', { name: 'Done' }).click()
  await openTask(page, 'Book flights')
  await page.locator('#task-date').fill(iso(20))
  await page.getByRole('button', { name: 'Done' }).click()
  await page.screenshot({ path: '/opt/cursor/artifacts/main_list_light.png' })

  await page.getByRole('button', { name: 'Due date' }).click()
  await page.screenshot({ path: '/opt/cursor/artifacts/sorted_by_due_date.png' })
  await page.getByRole('button', { name: 'Manual' }).click()

  await openTask(page, 'Call dentist')
  await page.getByRole('radio', { name: 'Weekly' }).check()
  await page.screenshot({ path: '/opt/cursor/artifacts/edit_task.png' })
  await page.getByRole('button', { name: 'Done' }).click()

  await page.getByRole('button', { name: 'Lists' }).click()
  await page.screenshot({ path: '/opt/cursor/artifacts/lists.png' })
  await page.getByRole('button', { name: 'Done' }).click()

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.locator('.legend').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '/opt/cursor/artifacts/settings_due_soon.png' })
  await page.getByRole('button', { name: 'Done' }).click()

  await page.getByRole('button', { name: 'Complete Buy milk' }).click()
  await page.getByRole('button', { name: /Completed/ }).click()
  await page.screenshot({ path: '/opt/cursor/artifacts/completed.png' })
  await page.getByRole('button', { name: 'Done' }).click()

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Dark' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.screenshot({ path: '/opt/cursor/artifacts/main_list_dark.png' })

  await page.setViewportSize({ width: 320, height: 700 })
  const narrow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)
  expect(narrow).toBe(true)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Light' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.setViewportSize({ width: 1280, height: 860 })
  await page.screenshot({ path: '/opt/cursor/artifacts/desktop_layout.png' })
})
