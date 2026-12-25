import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { watchProblems, withCsp } from './csp';

test.use({ serviceWorkers: 'block' });

async function download(page: Page, testId: string): Promise<{ name: string; bytes: Buffer }> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).click()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
}
const wav = (b: Buffer) => ({ rate: b.readUInt32LE(24), seconds: b.readUInt32LE(40) / b.readUInt32LE(28) });

test.describe('Home', () => {
  test('uncovers what each tool does on hover and with the keyboard', async ({ page }) => {
    const problems = watchProblems(page);
    await withCsp(page);
    await page.goto('/');
    const card = page.getByTestId('tool-card-F2-28');
    const line = card.getByRole('listitem').filter({ hasText: 'Llena formularios' });
    await expect(line).toHaveCSS('opacity', '0');
    await card.hover();
    await expect(line).toHaveCSS('opacity', '1');
    await page.mouse.move(0, 0);
    await expect(line).toHaveCSS('opacity', '0');
    await page.getByTestId('fav-btn-F2-18B').focus();
    for (let i = 0; i < 40 && !(await card.evaluate((e) => e.contains(document.activeElement))); i++) await page.keyboard.press('Tab');
    await expect(line).toHaveCSS('opacity', '1');
    await page.getByTestId('open-tool-F2-28').press('Enter');
    await expect(page).toHaveURL(/editar-pdf$/);
    expect(problems).toEqual([]);
  });

  test('filters with the category menu', async ({ page }) => {
    await page.goto('/');
    const cards = page.getByTestId(/^tool-card-/);
    await expect(cards.first()).toBeVisible();
    const all = await cards.count();
    expect(all).toBeGreaterThan(80);
    await page.getByTestId('category-tile-audio').click();
    await expect(cards).toHaveCount(2);
    await expect(page.getByTestId('category-tile-audio')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('btn-show-all').click();
    await expect(cards).toHaveCount(all);
  });
});

test.describe('Home on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
  test('has a button for the list and never scrolls sideways', async ({ page }) => {
    await page.goto('/');
    const line = page.getByTestId('tool-card-F2-29').getByRole('listitem').first();
    await page.getByTestId('features-btn-F2-29').tap();
    await expect(line).toHaveCSS('opacity', '1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});

test('every list fits inside its card in both languages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const locale of ['es-MX', 'en']) {
    await page.getByTestId('locale-selector').selectOption(locale);
    for (const width of [1440, 1280, 1024, 768, 545, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const cut = await page.evaluate(() => [...document.querySelectorAll('.tool-card__list, .tool-card__title span')].filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.closest('article')!.dataset.testid));
      expect.soft(cut, `${locale} ${width}`).toEqual([]);
    }
  }
});

test.describe('F2-28 PDF editor', () => {
  test('fills, covers, writes, adds fields and downloads under the production policy', async ({ page }) => {
    const problems = watchProblems(page);
    await withCsp(page);
    await page.goto('/herramientas/editar-pdf');
    await page.getByTestId('btn-load-sample').click();
    await expect(page.locator('canvas[data-ready]')).toHaveCount(1);
    const paper = page.getByTestId('f2-28-page-1');
    await paper.getByLabel('nombre').fill('José Ñandú');
    await paper.getByLabel('turno: Tarde').check();
    await page.getByTestId('f2-28-fields').getByLabel('area').selectOption('Compras');

    await page.getByTestId('f2-28-mode-cover').click();
    await paper.scrollIntoViewIfNeeded();
    const box = (await paper.boundingBox())!;
    const at = (x: number, y: number) => [box.x + (x * box.width) / 612, box.y + (y * box.width) / 612] as const;
    await page.mouse.move(...at(130, 405));
    await page.mouse.down();
    await page.mouse.move(...at(350, 430), { steps: 3 });
    await page.mouse.up();
    await expect(page.getByTestId('f2-28-cover')).toBeVisible();
    await expect(page.getByTestId('f2-28-cover-note')).toBeVisible();
    // Writing on top of a cover is the main reason to cover
    await page.getByTestId('f2-28-mode-text').click();
    await page.mouse.click(...at(140, 418));
    await page.keyboard.type('4815');
    await page.getByTestId('f2-28-mode-field-check').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('f2-28-field-check')).toBeFocused();

    const { name, bytes } = await download(page, 'f2-28-save');
    expect(name).toBe('solicitud-ejemplo-editado.pdf');
    const form = (await PDFDocument.load(bytes)).getForm();
    expect(form.getTextField('nombre').getText()).toBe('José Ñandú');
    expect(form.getDropdown('area').getSelected()).toEqual(['Compras']);
    expect(form.getRadioGroup('turno').getSelected()).toBe('Tarde');
    expect(form.getCheckBox('casilla_1').isChecked()).toBe(false);

    // The result opens again, with its new field
    page.on('dialog', (d) => d.accept());
    await page.getByTestId('btn-clear').click();
    await page.getByTestId('f2-28-file').setInputFiles({ name: 'otra.pdf', mimeType: 'application/pdf', buffer: bytes });
    await expect(page.getByTestId('f2-28-summary')).toContainText('Campos: 6');
    await page.getByTestId('btn-clear').click();
    await page.getByTestId('f2-28-file').setInputFiles({ name: 'falso.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hola') });
    await expect(page.getByTestId('tool-error-alert')).toContainText('falso.pdf');
    expect(problems).toEqual([]);
  });

  test('moves and deletes with the keyboard', async ({ page }) => {
    await page.goto('/herramientas/editar-pdf');
    await page.getByTestId('btn-load-sample').click();
    await page.getByTestId('f2-28-mode-field-text').focus();
    await page.keyboard.press('Enter');
    const item = page.getByTestId('f2-28-field-text');
    await expect(item).toBeFocused();
    const before = (await item.boundingBox())!;
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    const after = (await item.boundingBox())!;
    expect(after.x).toBeGreaterThan(before.x);
    expect(after.height).toBeGreaterThan(before.height);
    await page.keyboard.press('Delete');
    await expect(item).toHaveCount(0);
  });
});

test.describe('Audio tools under the production policy', () => {
  test('F2-29 extracts a clip from a video in several formats', async ({ page }) => {
    const problems = watchProblems(page);
    await withCsp(page);
    await page.goto('/herramientas/extraer-audio');
    await page.getByTestId('btn-load-sample').click();
    await expect(page.getByTestId('f2-29-info')).toContainText('0:04');
    // The preview needs media-src blob: in the policy
    await expect.poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
    await page.getByTestId('f2-29-part-part').check({ force: true });
    await page.getByTestId('f2-29-start').fill('0:01');
    await page.getByTestId('f2-29-end').fill('2.5');
    await page.getByTestId('f2-29-end').blur();
    for (const [format, magic] of [['mp3', '\xff'], ['flac', 'fLaC'], ['wav', 'RIFF']] as const) {
      const choice = page.getByTestId(`f2-29-format-${format}`);
      await page.locator('label', { has: choice }).click();
      await expect(choice).toBeChecked();
      await expect(page.getByTestId('f2-29-result')).toHaveCount(0);
      await page.getByTestId('f2-29-run').click();
      const { name, bytes } = await download(page, 'f2-29-download');
      expect(name).toBe(`video-ejemplo-fragmento.${format}`);
      expect(bytes.toString('latin1', 0, magic.length)).toBe(magic);
      if (format === 'wav') expect(wav(bytes).seconds).toBeCloseTo(1.5, 3);
    }
    await expect.poll(() => page.locator('audio').evaluate((a: HTMLAudioElement) => a.duration)).toBeCloseTo(1.5, 1);
    await page.getByTestId('btn-clear').click();
    await page.getByTestId('f2-29-file').setInputFiles({ name: 'falso.mp4', mimeType: 'video/mp4', buffer: Buffer.from('hola') });
    await expect(page.getByTestId('tool-error-alert')).toContainText('falso.mp4');
    expect(problems).toEqual([]);
  });

  test('F2-30 joins files with different rates in the chosen order', async ({ page }) => {
    const problems = watchProblems(page);
    await withCsp(page);
    await page.goto('/herramientas/unir-audios');
    await page.getByTestId('btn-load-sample').click();
    const list = page.getByTestId('f2-30-list').getByRole('listitem');
    await expect(list).toHaveCount(2);
    await page.getByRole('button', { name: 'Bajar entrada.wav' }).click();
    await expect(list.first()).toContainText('salida.wav');
    await page.getByRole('button', { name: 'Escuchar salida.wav' }).click();
    await expect(page.getByRole('button', { name: 'Detener salida.wav' })).toBeVisible();
    await page.getByTestId('f2-30-run').click();
    const { name, bytes } = await download(page, 'f2-30-download');
    expect(name).toBe('audios-unidos.wav');
    expect(wav(bytes)).toEqual({ rate: 44100, seconds: 3.2 });
    // Pitch of the first note tells which file went first: 523 Hz, not 262
    const crossings = Array.from({ length: 4410 }, (_, i) => bytes.readInt16LE(44 + 2 * i)).filter((v, i, a) => i > 0 && v >= 0 && a[i - 1]! < 0).length;
    expect(crossings).toBeGreaterThan(48);
    await page.getByRole('button', { name: 'Quitar entrada.wav' }).click();
    await expect(page.getByTestId('f2-30-run')).toBeDisabled();
    expect(problems).toEqual([]);
  });
});
