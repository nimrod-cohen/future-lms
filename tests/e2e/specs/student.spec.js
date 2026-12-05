// @ts-check
const { test, expect } = require('@playwright/test');
const fixtures = require('../fixtures');

/**
 * A student in a paced class: A1 opened yesterday, A2 opens in 2099, the rest
 * have no date (closed). The lesson list must show that, and the server must
 * refuse a lesson that hasn't opened even when asked for it directly.
 */
test.describe('student in a paced class', () => {
  // Read once setup has run (test files are collected before global setup).
  let f;
  test.beforeAll(() => {
    f = fixtures();
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('/lobby/');
    const card = page.locator(`.course-card[data-course-id='${f.course}']`);
    await expect(card).toBeVisible();
    await card.locator('button.enter-course').click();
    await expect(page.locator(`.sidebar-lesson[lesson-id='${f.lessons.a1}']`)).toBeAttached();
  });

  test('lesson list shows what is open, what is scheduled and when', async ({ page }) => {
    const row = id => page.locator(`.sidebar-lesson[lesson-id='${id}']`);

    await expect(row(f.lessons.a1)).not.toHaveClass(/locked/);

    await expect(row(f.lessons.a2)).toHaveClass(/locked/);
    // 2099-03-04 20:00, not this year, so the year is shown.
    await expect(row(f.lessons.a2).locator('.opens-at')).toHaveText('ייפתח ב־4.3.2099 בשעה 20:00');

    for (const id of [f.lessons.a3, f.lessons.b1, f.lessons.b2]) {
      await expect(row(id)).toHaveClass(/locked/);
      await expect(row(id).locator('.opens-at')).toHaveCount(0); // no date to announce
    }
  });

  test('a lesson with several videos says so, by the player and in the lesson list', async ({ page }) => {
    const chips = page.locator('.lesson-parts .lesson-part');
    const rows = page.locator(`.sidebar-lesson-videos[lesson-id='${f.lessons.a1}'] .sidebar-video`);

    await expect(page.locator(`.sidebar-lesson[lesson-id='${f.lessons.a1}'] .video-count-pill`)).toHaveText('4 סרטונים');
    await expect(page.locator('.lesson-videos .lesson-title')).toHaveText('E2E Lesson A1');

    await expect(chips).toHaveCount(4);
    await expect(chips.nth(0)).toHaveClass(/current/);
    await expect(chips.nth(0).locator('.part-meta')).toHaveText('1:04:37 · מתנגן');
    await expect(chips.nth(1).locator('.part-meta')).toHaveText('1:35 · טרם נצפה');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toBeVisible();
    await expect(rows.nth(0)).toHaveClass(/current/);

    // A chip switches video; the list follows.
    await chips.nth(1).click();
    await expect(chips.nth(1)).toHaveClass(/current/);
    await expect(rows.nth(1)).toHaveClass(/current/);
    await expect(page.locator('.video-container iframe')).toHaveAttribute('src', /424243/);

    // And a row in the list switches back.
    await rows.nth(0).click();
    await expect(chips.nth(0)).toHaveClass(/current/);
    await expect(page.locator('.video-container iframe')).toHaveAttribute('src', /424242/);

    // The fixture videos don't exist on Vimeo, so "ended" can't fire here:
    // show the card it would show and follow its button.
    await page.evaluate(() => _classroom.showVideoEndCard(1));
    await expect(page.locator('.video-end-card')).toContainText('השיעור ממשיך בסרטון 2');
    await page.locator('.video-end-next').click();
    await expect(chips.nth(1)).toHaveClass(/current/);
    await expect(page.locator('.video-end-card')).toHaveCount(0);
  });

  test('server refuses a lesson that has not opened yet', async ({ page }) => {
    const ask = lessonId =>
      page.request
        .post('/wp-admin/admin-ajax.php', {
          form: { action: 'get_lesson_content', course_id: String(f.course), lesson_id: String(lessonId) },
        })
        .then(r => r.json());

    expect((await ask(f.lessons.a1)).error).toBeUndefined();
    expect((await ask(f.lessons.a2)).error).toBe('Failed to load class');
    expect((await ask(f.lessons.a3)).error).toBe('Failed to load class');
  });
});
