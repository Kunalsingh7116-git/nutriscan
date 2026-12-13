const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dayStreak } = require('./profileStats');

test('streak counts distinct calendar dates across gaps, leap days and year boundaries', () => {
  assert.equal(dayStreak([], '2026-01-01'), 0);
  assert.equal(dayStreak(['2025-12-30', '2026-01-02'], '2026-01-01'), 0);
  assert.equal(dayStreak(['2025-12-31', '2026-01-01', '2026-01-01'], '2026-01-01'), 2);
  assert.equal(dayStreak(['2024-02-29', '2024-02-28', '2024-02-26'], '2024-03-01'), 2);
});
