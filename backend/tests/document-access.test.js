import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessSubmissionDocument } from '../src/documentAccess.js';

const submission = {
    company_id: 10,
    status: 'submitted',
    first_officer_id: null,
    final_officer_id: null,
};

test('company can access only its own submission document', () => {
    assert.equal(canAccessSubmissionDocument({ id: 10, role: 'company' }, submission), true);
    assert.equal(canAccessSubmissionDocument({ id: 11, role: 'company' }, submission), false);
});

test('officers can access only documents in their workflow scope', () => {
    assert.equal(canAccessSubmissionDocument({ id: 20, role: 'first_officer' }, submission), true);
    assert.equal(canAccessSubmissionDocument({ id: 21, role: 'first_officer' }, { ...submission, status: 'assigned', first_officer_id: 20 }), false);
    assert.equal(canAccessSubmissionDocument({ id: 30, role: 'final_officer' }, { ...submission, status: 'assigned', final_officer_id: 30 }), true);
    assert.equal(canAccessSubmissionDocument({ id: 31, role: 'final_officer' }, { ...submission, status: 'assigned', final_officer_id: 30 }), false);
});

test('admin can access documents for oversight', () => {
    assert.equal(canAccessSubmissionDocument({ id: 1, role: 'admin' }, submission), true);
});
