import { expect, test } from '@playwright/test'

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
  await math.getByRole('checkbox', { name: 'Chapter 1' }).click()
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
