import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { watchProblems, withCsp } from './csp';

test.use({ serviceWorkers: 'block' });

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = watchProblems(page);
  await withCsp(page);
});
test.afterEach(() => expect(problems).toEqual([]));

const save = async (page: Page, testId: string) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).click()]);
  return { name: d.suggestedFilename(), doc: await PDFDocument.load(readFileSync(await d.path())) };
};
const pdf = async (name: string, widths: number[]) => {
  const d = await PDFDocument.create();
  for (const w of widths) d.addPage([w, 700]).drawText(String(w), { x: 60, y: 400, size: 90 });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) };
};
/** Pictures drawn on a page, counted by what the page refers to */
const pictures = (doc: PDFDocument, page: number) => doc.getPage(page).node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length ?? 0;

test.describe('F2-34 organizes pages', () => {
  const order = (page: Page) => page.getByTestId('f2-34-pages').locator('.text-muted').allTextContents();
  const start = async (page: Page) => {
    await page.goto('/herramientas/organizar-pdf');
    await page.getByTestId('f2-34-file').setInputFiles(await pdf('hojas.pdf', [501, 502, 503, 504]));
    await expect(page.locator('canvas[data-ready]')).toHaveCount(4);
  };

  test('drags one page and several, and undoes it', async ({ page }) => {
    await start(page);
    const drag = async (from: number, to: number) => {
      const [a, b] = [(await page.getByTestId(`f2-34-card-${from}`).boundingBox())!, (await page.getByTestId(`f2-34-card-${to}`).boundingBox())!];
      await page.mouse.move(a.x + a.width / 2, a.y + 60);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + 60, { steps: 6 });
      await page.mouse.move(b.x + b.width * 0.8, b.y + 60);
      await page.mouse.up();
    };
    await drag(1, 3);
    expect(await order(page)).toEqual(['Era la 2', 'Era la 3', 'Era la 1', 'Era la 4']);
    await expect(page.getByTestId('f2-34-summary')).not.toContainText('Elegidas');
    for (const n of [1, 3]) await page.getByTestId(`f2-34-card-${n}`).getByRole('button', { name: /^Página/ }).click();
    await expect(page.getByTestId('f2-34-summary')).toContainText('Elegidas: 2');
    await drag(1, 4);
    expect(await order(page)).toEqual(['Era la 3', 'Era la 4', 'Era la 2', 'Era la 1']);
    await page.getByTestId('f2-34-undo').click();
    await page.getByTestId('f2-34-undo').click();
    expect(await order(page)).toEqual(['Era la 1', 'Era la 2', 'Era la 3', 'Era la 4']);
    await expect(page.getByTestId('f2-34-undo')).toBeDisabled();
  });

  test('turns, deletes, repeats, mixes files and shows the result', async ({ page }) => {
    await start(page);
    await page.getByRole('button', { name: 'Girar la página 1' }).click();
    await page.getByRole('button', { name: 'Borrar la página 2' }).click();
    await page.getByTestId('f2-34-more').setInputFiles(await pdf('otro.pdf', [601]));
    await expect(page.getByTestId('f2-34-pages').locator('li')).toHaveCount(4);
    await page.getByTestId('f2-34-card-4').getByRole('button', { name: /^Página/ }).press('Enter');
    await page.getByTestId('f2-34-duplicate').click();
    await page.getByTestId('f2-34-back').click();
    await page.getByTestId('f2-34-blank').click();
    await page.getByTestId('f2-34-build').click();
    await expect(page.getByTestId('pdf-viewer-place')).toContainText('de 6');
    const { name, doc } = await save(page, 'pdf-viewer-download');
    expect(name).toBe('hojas-organizado.pdf');
    expect(doc.getPages().map((p) => [p.getWidth(), p.getRotation().angle])).toEqual([[501, 90], [503, 0], [601, 0], [601, 0], [504, 0], [601, 0]]);
    // A change afterwards removes the old result
    await page.getByTestId('f2-34-undo').click();
    await expect(page.getByTestId('pdf-viewer')).toHaveCount(0);
  });

  test('explains a wrong file and survives deleting everything', async ({ page }) => {
    await page.goto('/herramientas/organizar-pdf');
    await page.getByTestId('f2-34-file').setInputFiles({ name: 'falso.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hola') });
    await expect(page.getByTestId('tool-error-alert')).toContainText('falso.pdf');
    await page.getByTestId('btn-load-sample').click();
    await expect(page.getByTestId('f2-34-pages').locator('li')).toHaveCount(5);
    await page.getByTestId('f2-34-all').click();
    await page.getByTestId('f2-34-delete').click();
    await expect(page.getByTestId('f2-34-build')).toBeDisabled();
    await page.getByTestId('f2-34-undo').click();
    await expect(page.getByTestId('f2-34-pages').locator('li')).toHaveCount(5);
  });
});

test.describe('F2-35 signs', () => {
  const start = async (page: Page) => {
    await page.goto('/herramientas/firmar-pdf');
    await page.getByTestId('btn-load-sample').click();
    await expect(page.locator('canvas[data-ready]').first()).toBeVisible();
    await page.getByTestId('f2-35-new').click();
  };
  const scribble = async (page: Page) => {
    const box = (await page.getByTestId('f2-35-canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.6);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) await page.mouse.move(box.x + box.width * (0.2 + i * 0.03), box.y + box.height * (0.6 + Math.sin(i) * 0.25));
    await page.mouse.up();
  };

  test('draws a signature, moves it, repeats it on every page and saves', async ({ page }) => {
    await start(page);
    await expect(page.getByTestId('f2-35-accept')).toBeDisabled();
    await scribble(page);
    await page.getByTestId('f2-35-accept').click();
    const mark = page.getByTestId('f2-28-image');
    await expect(mark).toBeFocused();
    const before = (await mark.boundingBox())!;
    await page.mouse.move(before.x + 20, before.y + 10);
    await page.mouse.down();
    await page.mouse.move(before.x + 90, before.y + 60, { steps: 4 });
    await page.mouse.up();
    const moved = (await mark.boundingBox())!;
    expect(moved.x - before.x).toBeCloseTo(70, 0);
    await page.keyboard.press('Shift+ArrowRight');
    const grown = (await mark.boundingBox())!;
    expect(grown.width / grown.height).toBeCloseTo(before.width / before.height, 1);
    expect(grown.width).toBeGreaterThan(before.width);
    await page.getByTestId('f2-35-every').click();
    await expect(page.getByTestId('f2-35-summary')).toContainText('Firmas puestas: 2');
    await page.getByTestId('f2-35-date').click();
    const { name, doc } = await save(page, 'f2-35-save');
    expect(name).toBe('contrato-ejemplo-firmado.pdf');
    expect([pictures(doc, 0), pictures(doc, 1)]).toEqual([1, 1]);
    // The same picture is stored once, with its transparency
    expect(doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image') && o.dict.has(PDFName.of('SMask')))).toHaveLength(1);
  });

  test('cleans the photo of a signature', async ({ page }) => {
    await start(page);
    await page.getByTestId('f2-35-way-photo').click();
    const photo = await page.evaluate(() => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [900, 500];
      const g = c.getContext('2d')!;
      const light = g.createLinearGradient(0, 0, 900, 0);
      light.addColorStop(0, 'rgb(240,238,230)');
      light.addColorStop(1, 'rgb(130,128,120)');
      g.fillStyle = light;
      g.fillRect(0, 0, 900, 500);
      g.strokeStyle = 'rgb(35,35,45)';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(200, 300);
      g.bezierCurveTo(300, 100, 400, 450, 700, 200);
      g.stroke();
      return c.toDataURL('image/jpeg', 0.8).split(',')[1]!;
    });
    await page.getByTestId('f2-35-photo').setInputFiles({ name: 'firma.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') });
    await page.getByTestId('f2-35-ink-blue').click();
    const preview = page.getByTestId('f2-35-preview');
    await expect(preview).toBeVisible();
    // Only the stroke is left: cropped to it and with clear corners
    await expect.poll(() => preview.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeLessThan(540);
    const corner = await preview.evaluate((i: HTMLImageElement) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [i.naturalWidth, i.naturalHeight];
      const g = c.getContext('2d')!;
      g.drawImage(i, 0, 0);
      return [g.getImageData(1, 1, 1, 1).data[3], g.getImageData(c.width - 2, c.height - 2, 1, 1).data[3]];
    });
    expect(corner).toEqual([0, 0]);
    await page.getByTestId('f2-35-accept').click();
    await expect(page.getByTestId('f2-28-image')).toHaveCount(1);
  });

  test('types a name, closes with Escape and works in the full window', async ({ page }) => {
    await start(page);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('f2-35-pad')).toHaveCount(0);
    await page.getByTestId('f2-35-expand').click();
    await page.getByTestId('f2-35-new').click();
    await page.getByTestId('f2-35-way-name').click();
    await page.getByTestId('f2-35-name').fill('Ana Muñoz');
    await page.getByTestId('f2-35-name').press('Enter');
    await expect(page.getByTestId('f2-28-image')).toHaveCount(1);
    await page.keyboard.press('Delete');
    await expect(page.getByTestId('f2-28-image')).toHaveCount(0);
    await page.locator('.editor').evaluate((e) => (e.scrollTop = 0));
    // The signature is still at hand to place it again
    await page.getByTestId('f2-35-signatures').getByRole('button', { name: /poner/i }).click();
    await expect(page.locator('[data-page="0"]').getByTestId('f2-28-image')).toHaveCount(1);
    await page.locator('.editor').evaluate((e) => (e.scrollTop = e.scrollHeight));
    await page.getByTestId('f2-35-here').click();
    await expect(page.locator('[data-page="1"]').getByTestId('f2-28-image')).toHaveCount(1);
    await expect(page.locator('[data-page="0"]').getByTestId('f2-28-image')).toHaveCount(0);
  });
});

test.describe('With fingers', () => {
  test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  const swipe = async (page: Page, from: [number, number], to: [number, number]) => {
    const c = await page.context().newCDPSession(page);
    const at = ([x, y]: number[]) => ({ touchPoints: [{ x: x!, y: y! }] });
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', ...at(from) });
    for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', ...at([from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]) });
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  test('moves a page by its handle', async ({ page }) => {
    await page.goto('/herramientas/organizar-pdf');
    await page.getByTestId('btn-load-sample').tap();
    await expect(page.locator('canvas[data-ready]').first()).toBeVisible();
    await page.getByTestId('f2-34-card-1').evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 330));
    const grip = (await page.getByTestId('f2-34-card-1').locator('[data-grip]').boundingBox())!;
    const next = (await page.getByTestId('f2-34-card-2').boundingBox())!;
    await swipe(page, [grip.x + 20, grip.y + 20], [next.x + next.width * 0.8, next.y + 50]);
    await expect(page.getByTestId('f2-34-card-1')).toContainText('Era la 2');
    expect(await wide(page)).toBe(0);
  });

  test('signs with a finger', async ({ page }) => {
    await page.goto('/herramientas/firmar-pdf');
    await page.getByTestId('btn-load-sample').tap();
    await page.getByTestId('f2-35-new').tap();
    const pad = (await page.getByTestId('f2-35-canvas').boundingBox())!;
    expect(pad.width).toBeGreaterThan(330);
    await swipe(page, [pad.x + 40, pad.y + 90], [pad.x + 280, pad.y + 40]);
    await page.getByTestId('f2-35-accept').tap();
    await expect(page.getByTestId('f2-28-image')).toHaveCount(1);
    expect(await wide(page)).toBe(0);
    const { doc } = await save(page, 'f2-35-save-small');
    expect(pictures(doc, 0) + pictures(doc, 1)).toBe(1);
  });
});
