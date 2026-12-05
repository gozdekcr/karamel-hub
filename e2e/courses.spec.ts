import { createUsers } from '../tests/localStack.ts'
import { expect, test } from './fixtures.ts'
import { signedInPage } from './session.ts'

// P1-08: Courses and tasks. One sign-up per run (local Auth rate limit, see auth.spec.ts).

test.use({ locale: 'en-US' })

test('courses and tasks: add, mark done, edit, archive, restore, delete', async ({ page }) => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(`e2e-${id}@example.com`)
  await page.getByLabel('Password').fill('e2e-pass-123')
  await page.getByLabel('Username').fill(`e2e_${id}`.slice(0, 20))
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')

  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Courses and tasks' }).click()
  await expect(page).toHaveURL('/courses')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Courses and tasks')
  await expect(page.getByText('No courses or tasks yet.')).toBeVisible()

  // Add a course (trimmed); the same name in another case is refused before sending.
  await page.getByLabel('Course name').fill('  Math  ')
  // The counter counts like the database: after trimming (UI_UX.md §5).
  await expect(page.getByText('4/50')).toBeVisible()
  await page.getByRole('button', { name: 'Add course' }).click()
  const math = page.getByRole('region', { name: 'Math' })
  await expect(math).toBeVisible()
  await page.getByLabel('Course name').fill('MATH')
  await page.getByRole('button', { name: 'Add course' }).click()
  await expect(page.getByRole('alert')).toHaveText(/already have a course with this name/)
  await page.getByLabel('Course name').fill('')
  await page.getByRole('button', { name: 'Add course' }).click()
  await expect(page.getByRole('alert')).toHaveText('Enter a course name.')

  // Add two tasks to the course and mark the first one done: it moves below the open one.
  await math.getByLabel('New task').fill('Chapter 1')
  await expect(math.getByText('9/200')).toBeVisible()
  await math.getByRole('button', { name: 'Add task' }).click()
  await math.getByLabel('New task').fill('Chapter 2')
  await math.getByRole('button', { name: 'Add task' }).click()
  await expect(math.getByRole('checkbox')).toHaveCount(2)
  // click, not check(): the box turns on after the optimistic update, a moment later.
  // Wait for the write itself before the reload below, or the reload could cancel it (task 060).
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/tasks') && r.request().method() === 'PATCH')
  await math.getByRole('checkbox', { name: 'Chapter 1' }).click()
  expect((await saved).ok()).toBe(true)
  await expect(math.getByRole('checkbox', { name: 'Chapter 1' })).toBeChecked()
  await expect(math.getByRole('listitem').last()).toContainText('Chapter 1')

  // Stored in the database: still done after a reload.
  await page.reload()
  await expect(math.getByRole('checkbox', { name: 'Chapter 1' })).toBeChecked()
  await expect(math.getByRole('checkbox', { name: 'Chapter 2' })).not.toBeChecked()

  // Edit a task: new title, moved out of the course.
  await math.getByRole('button', { name: 'Edit “Chapter 2”' }).click()
  await math.getByLabel('Task title').fill('Chapter 2 exercises')
  await math.getByLabel('Course', { exact: true }).selectOption({ label: 'No course' })
  await math.getByRole('button', { name: 'Save' }).click()
  const noCourse = page.getByRole('region', { name: 'Tasks without a course' })
  await expect(noCourse.getByRole('checkbox', { name: 'Chapter 2 exercises' })).toBeVisible()
  await expect(math.getByRole('checkbox')).toHaveCount(1)

  // Rename, archive and restore the course.
  await math.getByRole('button', { name: 'Rename “Math”' }).click()
  await page.getByLabel('Course name').nth(1).fill('Mathematics')
  await page.getByRole('button', { name: 'Save' }).click()
  const mathematics = page.getByRole('region', { name: 'Mathematics' })
  await expect(mathematics).toBeVisible()
  await mathematics.getByRole('button', { name: 'Archive “Mathematics”' }).click()
  await expect(mathematics).toHaveCount(0)
  await page.getByText('Archive (1)').click()
  await page.getByRole('button', { name: 'Restore “Mathematics”' }).click()
  await expect(mathematics.getByRole('checkbox', { name: 'Chapter 1' })).toBeChecked()

  // Delete a task, confirmed in the page.
  await noCourse.getByRole('button', { name: 'Delete “Chapter 2 exercises”' }).click()
  await noCourse.getByRole('group', { name: 'Delete this task?' }).getByRole('button', { name: 'Delete' }).click()
  await expect(noCourse.getByText('No tasks without a course.')).toBeVisible()
})

// Task 060: a task list refetch that answered while "done" was still being written showed the
// task as open again until the write finished. The write is held here, and adding another task
// refetches the list in between.
test('a task marked done stays checked while the write is pending, even if the list refetches', async ({ browser, baseURL }) => {
  const [user] = await createUsers(1, 'td')
  const { data: course, error } = await user!.client
    .from('courses')
    .insert({ name: 'Math', user_id: user!.id })
    .select('id')
    .single()
  expect(error).toBeNull()
  await user!.client.from('tasks').insert({ title: 'Chapter 1', course_id: course!.id, user_id: user!.id })
  const page = await signedInPage(browser, baseURL!, user!)
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  let readsWhileHeld = 0
  let holding = false
  await page.route('**/rest/v1/tasks*', async (route) => {
    if (route.request().method() === 'PATCH') {
      holding = true
      await held
      holding = false
    } else if (holding && route.request().method() === 'GET') readsWhileHeld += 1
    await route.continue()
  })
  await page.goto('/courses')
  const math = page.getByRole('region', { name: 'Math' })
  const box = math.getByRole('checkbox', { name: 'Chapter 1' })
  await box.click()
  await expect(box).toBeChecked()
  await math.getByLabel('New task').fill('Chapter 2')
  await math.getByRole('button', { name: 'Add task' }).click()
  await expect(math.getByRole('checkbox', { name: 'Chapter 2' })).toBeVisible()
  expect(readsWhileHeld, 'the list was refetched while the write was held').toBeGreaterThan(0)
  await expect(box).toBeChecked()
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/tasks') && r.request().method() === 'PATCH')
  release()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(box).toBeChecked()
})
