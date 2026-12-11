import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidTokenVersion } from '../src/auth.js';

test('rejects stale JWTs when token versions do not match', () => {
    assert.equal(hasValidTokenVersion({ token_version: 3 }, { token_version: 3 }), true);
    assert.equal(hasValidTokenVersion({ token_version: 3 }, { token_version: 4 }), false);
    assert.equal(hasValidTokenVersion({ token_version: 3 }, null), false);
});
