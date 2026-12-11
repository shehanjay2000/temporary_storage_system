import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportQuery } from '../src/routes/reportRouter.js';

test('adds company and approved-date filters as SQL parameters', () => {
    const result = buildReportQuery({
        query: {
            company: 'BOI Test',
            from: '2026-01-01',
            to: '2026-03-31',
            sortBy: 'time',
            order: 'desc',
        },
    });

    assert.deepEqual(result.params, ['%BOI Test%', '2026-01-01', '2026-03-31']);
    assert.match(result.sql, /ILIKE \$1/);
    assert.match(result.sql, /final_reviewed_at::date >= \$2::date/);
    assert.match(result.sql, /final_reviewed_at::date <= \$3::date/);
    assert.match(result.sql, /WHERE s\.status = 'approved'/);
});

test('rejects invalid date ranges and oversized company filters', () => {
    assert.match(buildReportQuery({ query: { from: '2026-02-30' } }).error, /valid/);
    assert.match(buildReportQuery({ query: { from: '2026-03-01', to: '2026-02-01' } }).error, /on or before/);
    assert.match(buildReportQuery({ query: { company: 'x'.repeat(201) } }).error, /200 characters/);
});
