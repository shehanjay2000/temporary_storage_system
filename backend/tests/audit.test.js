import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuditLog } from '../src/audit.js';

test('createAuditLog inserts the audit row with actor, action and details', async () => {
    let captured;

    const query = async (sql, params) => {
        captured = { sql, params };
        return { rows: [] };
    };

    await createAuditLog(query, {
        actorUserId: 7,
        action: 'submission_assigned',
        entityType: 'submission',
        entityId: 12,
        details: { final_officer_id: 3 }
    });

    assert.match(captured.sql, /INSERT INTO audit_logs/i);
    assert.deepEqual(captured.params, [7, 'submission_assigned', 'submission', 12, { final_officer_id: 3 }]);
});
