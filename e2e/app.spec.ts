import { expect, test } from '@playwright/test';

/**
 * Generates a valid 1-second 8kHz mono PCM WAV buffer in memory so
 * Web Audio & HTMLAudioElement decode and play it in headless Chromium.
 */
function createSyntheticWavBuffer(durationSec = 1): Buffer {
  const sampleRate = 8000;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 12000);
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf;
}

test.describe('SonicVault End-to-End PWA Suite', () => {
  test('desktop shell, local WAV import persistence, playlists, EQ, stats, backup export & offline boot', async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Desktop 4-zone bento shell & zero horizontal overflow
    await expect(page.getByText('SonicVault', { exact: true }).first()).toBeVisible();
    await expect(page.getByPlaceholder('What do you want to play?')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    // 2. Open Keyboard Shortcuts modal with '?' and close with Escape
    await page.keyboard.press('Shift+?');
    await expect(page.getByRole('heading', { name: 'Keyboard Shortcuts' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Keyboard Shortcuts' })).toBeHidden();

    // 3. Navigate to Offline Vault and import synthetic WAV audio
    await page.getByRole('button', { name: /Offline Vault/i }).first().click();
    await expect(page.getByRole('button', { name: /Import Files/i })).toBeVisible();

    const wavBuffer = createSyntheticWavBuffer(2);
    const fileInput = page.locator('input[type="file"][accept*="audio"]').first();
    await fileInput.setInputFiles({
      name: 'Test Artist - E2E Anthem.wav',
      mimeType: 'audio/wav',
      buffer: wavBuffer,
    });

    await expect(page.getByText('E2E Anthem')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('1 track', { exact: true })).toBeVisible({ timeout: 5_000 });

    const beforeReloadCount = await page.evaluate(async () => {
      return new Promise<number>((resolve) => {
        const req = indexedDB.open('SonicVaultDB');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('tracks', 'readonly');
          const countReq = tx.objectStore('tracks').count();
          countReq.onsuccess = () => resolve(countReq.result);
        };
      });
    });
    expect(beforeReloadCount).toBeGreaterThanOrEqual(1);

    // 4. Reload page to verify IndexedDB persistence
    await page.reload();
    const afterReloadCount = await page.evaluate(async () => {
      return new Promise<number>((resolve) => {
        const req = indexedDB.open('SonicVaultDB');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('tracks', 'readonly');
          const countReq = tx.objectStore('tracks').count();
          countReq.onsuccess = () => resolve(countReq.result);
        };
      });
    });
    expect(afterReloadCount).toBeGreaterThanOrEqual(1);
    await page.getByRole('button', { name: /Offline Vault/i }).first().click();
    await expect(page.getByText('E2E Anthem')).toBeVisible({ timeout: 10_000 });

    // Play imported track and verify player controls
    await page.getByText('E2E Anthem').first().click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 8_000 });

    // 5. Switch EQ preset inside Right Drawer Audio FX tab
    await page.getByRole('button', { name: 'Audio FX' }).first().click();
    await page.getByLabel('Select EQ Preset').selectOption('eq-bass-boost');
    await expect(page.getByText('-3 dB')).toBeVisible();
    await expect(page.getByText('+6', { exact: true })).toBeVisible();

    // 6. Create a custom playlist from Sidebar
    await page.getByRole('button', { name: 'Create playlist' }).first().click();
    await page.getByLabel('Playlist Name').fill('E2E Mix');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'E2E Mix' })).toBeVisible();

    // 7. Open Mini Wrapped Stats view
    await page.getByRole('button', { name: 'Listening Stats' }).click();
    await expect(page.getByRole('heading', { name: 'Mini Wrapped' })).toBeVisible();

    // 8. Open Settings, toggle AMOLED Black, and export JSON backup
    await page.getByRole('button', { name: 'Settings' }).first().click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

    await page.getByRole('switch', { name: 'Toggle AMOLED Pure Black mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-amoled', 'true');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export JSON Backup' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^sonicvault-backup-\d{4}-\d{2}-\d{2}\.json$/);

    // 9. Wait for Service Worker registration then go offline & reload PWA
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await context.setOffline(true);
    await page.reload();

    await expect(page.getByText('SonicVault', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: /Offline Vault/i }).first().click();
    await expect(
      page.getByRole('main', { name: 'Main view' }).getByText('E2E Anthem')
    ).toBeVisible();
    await context.setOffline(false);

    expect(pageErrors).toEqual([]);
  });

  test('mobile 375x812 responsive layout, drawer, and Settings access with zero overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'SonicVault', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Settings' }).first()).toBeVisible();

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);

    // Open Mobile Menu Drawer and navigate to Settings
    await page.getByRole('button', { name: 'Open SonicVault menu' }).click();
    await expect(page.getByRole('dialog', { name: 'SonicVault Menu and Settings' })).toBeVisible();
    await page.getByRole('button', { name: /Settings, Theme & YouTube Key/i }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  });
});
