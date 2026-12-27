import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareVersions,
  evaluateUpdateCheck,
  fetchRemoteVersionInfo,
  isNewerVersion,
  normalizeRemoteVersionInfo,
  sanitizeUpdateDetailsUrl,
  selectReleaseNotesForLang,
  UPDATE_DISMISS_COOLDOWN_MS,
} from './appVersion';

test('detects newer semantic versions accurately including multi-digit segments', () => {
  assert.equal(compareVersions('1.0.1', '1.0.0'), 1);
  assert.equal(compareVersions('1.10.0', '1.2.0'), 1);
  assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(compareVersions('v1.0.1', '1.0.0'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0-beta.1'), 1);
  assert.equal(isNewerVersion('1.1.0', '1.0.0'), true);
});

test('does not notify when remote version matches or is older or invalid', () => {
  assert.equal(evaluateUpdateCheck({ version: '1.0.0' }, '1.0.0').hasUpdate, false);
  assert.equal(evaluateUpdateCheck({ version: '0.9.5' }, '1.0.0').hasUpdate, false);
  assert.equal(evaluateUpdateCheck({ version: 'not-a-version' }, '1.0.0').hasUpdate, false);
  assert.equal(evaluateUpdateCheck(null, '1.0.0').hasUpdate, false);
  assert.equal(evaluateUpdateCheck({ version: '1.0.0', notes: 'Same' }, '1.0.0').shouldNotify, false);
});

test('suppresses repeated notification for dismissed version within cooldown, then notifies on newer version', () => {
  const now = 1_700_000_000_000;
  const dismissed = { version: '1.1.0', dismissedAt: now - 1000 * 60 * 30 };

  const sameVersionSoon = evaluateUpdateCheck({ version: '1.1.0', notes: 'Fix' }, '1.0.0', dismissed, now);
  assert.equal(sameVersionSoon.hasUpdate, true);
  assert.equal(sameVersionSoon.shouldNotify, false);

  const sameVersionAfterCooldown = evaluateUpdateCheck(
    { version: '1.1.0', notes: 'Fix' },
    '1.0.0',
    dismissed,
    now + UPDATE_DISMISS_COOLDOWN_MS
  );
  assert.equal(sameVersionAfterCooldown.hasUpdate, true);
  assert.equal(sameVersionAfterCooldown.shouldNotify, true);

  const newerVersion = evaluateUpdateCheck({ version: '1.2.0', notes: 'New' }, '1.0.0', dismissed, now);
  assert.equal(newerVersion.hasUpdate, true);
  assert.equal(newerVersion.shouldNotify, true);
});

test('sanitizes detailsUrl to block unsafe schemes and protocol-relative URLs', () => {
  assert.equal(sanitizeUpdateDetailsUrl('https://example.com/releases/1.1.0'), 'https://example.com/releases/1.1.0');
  assert.equal(sanitizeUpdateDetailsUrl('/changelog'), '/changelog');
  assert.equal(sanitizeUpdateDetailsUrl('//evil.com/phish'), '');
  assert.equal(sanitizeUpdateDetailsUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeUpdateDetailsUrl('data:text/html,<script>alert(1)</script>'), '');
});

test('normalizes localized notes and selects matching language with fallback', () => {
  const info = normalizeRemoteVersionInfo({
    version: '1.2.0',
    releaseDate: '2026-12-25',
    notes: {
      ar: 'تحسين الطباعة والأداء',
      en: 'Improved printing and speed',
    },
    detailsUrl: 'https://example.com/rtm-v1.2.0',
  });
  assert.ok(info);
  assert.equal(info.version, '1.2.0');
  assert.equal(info.releaseDate, '2026-12-25');
  assert.equal(selectReleaseNotesForLang(info, 'ar'), 'تحسين الطباعة والأداء');
  assert.equal(selectReleaseNotesForLang(info, 'en'), 'Improved printing and speed');
  assert.equal(selectReleaseNotesForLang(info, 'ckb'), 'تحسين الطباعة والأداء');
});

test('handles offline or failing or non-JSON version fetches quietly without throwing', async () => {
  const failingFetch = async () => {
    throw new Error('Network unreachable');
  };
  assert.equal(await fetchRemoteVersionInfo(failingFetch as typeof fetch), null);

  const htmlFallbackFetch = async () =>
    new Response('<!doctype html><html></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  assert.equal(await fetchRemoteVersionInfo(htmlFallbackFetch as typeof fetch), null);

  const okFetch = async () =>
    new Response(JSON.stringify({ version: '1.0.5', notes: 'Bug fixes' }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  const remote = await fetchRemoteVersionInfo(okFetch as typeof fetch);
  assert.equal(remote?.version, '1.0.5');
  assert.equal(remote?.notes, 'Bug fixes');
});
