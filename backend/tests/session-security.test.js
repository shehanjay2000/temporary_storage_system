import test from 'node:test';
import assert from 'node:assert/strict';
import { revokeUserSessions, buildAuditLogQuery } from '../src/auth.js';

test('increments the token version to revoke all active sessions', async () => {
    let captured;
    const query = async (sql, params) => {
        captured = { sql, params };
        return { rows: [] };
    };

    await revokeUserSessions(query, 12);

    assert.match(captured.sql, /UPDATE users/i);
    assert.match(captured.sql, /SET token_version/i);
    assert.deepEqual(captured.params, [12]);
});

test('builds a safe audit log filter into a parameterized query', () => {
    const { sql, params } = buildAuditLogQuery({
        action: 'submission_decision',
        entityType: 'submission',
        userId: 7,
        limit: 20,
    });

    assert.match(sql, /WHERE/i);
    assert.equal(params[0], 'submission_decision');
    assert.equal(params[1], 'submission');
    assert.equal(params[2], 7);
    assert.equal(params[3], 20);
});
