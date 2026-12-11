import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidFileSignature, isAllowedUpload, validateSubmission } from '../src/submissionValidation.js';

const validBody = {
    company_name: 'Example Co',
    tin_number: '12345',
    company_address: '1 Main Street',
    warehouse_type: 'boi_approved',
    warehouse_address: '2 Main Street',
    purpose_of_request: 'Temporary storage',
    description_of_goods: 'Raw materials',
    storage_start_date: '2026-01-01',
    storage_end_date: '2026-01-02',
    goods_types: ['Raw materials'],
};

test('validates required fields and derives duration from calendar dates', () => {
    const result = validateSubmission(validBody);
    assert.deepEqual(result.errors, []);
    assert.equal(result.durationDays, 2);
});

test('rejects invalid dates, reversed periods, invalid enums and oversized text', () => {
    const result = validateSubmission({
        ...validBody,
        description_of_goods: 'x'.repeat(5001),
        storage_start_date: '2026-02-30',
        storage_end_date: '2026-01-01',
        warehouse_type: 'unknown',
        goods_types: ['arbitrary'],
    });
    assert.ok(result.errors.some((error) => error.includes('description_of_goods')));
    assert.ok(result.errors.some((error) => error.includes('storage_start_date')));
    assert.ok(result.errors.some((error) => error.includes('warehouse_type')));
    assert.ok(result.errors.some((error) => error.includes('goods_types')));
});

test('accepts only supported image/PDF extensions and matching content signatures', () => {
    const pdf = { originalname: 'permit.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7') };
    assert.equal(isAllowedUpload(pdf), true);
    assert.equal(hasValidFileSignature(pdf), true);
    assert.equal(isAllowedUpload({ ...pdf, originalname: 'permit.exe' }), false);
    assert.equal(hasValidFileSignature({ ...pdf, buffer: Buffer.from('not a pdf') }), false);
});
