const GOODS_TYPES = new Set(['Raw materials', 'Finished goods', 'Machinery and equipment', 'Other']);
const DOCUMENT_TYPES = new Set(['B/L', 'Invoice', 'Packing List', 'Certificate of Origin', 'Import Permit', 'Other']);
const TEXT_LIMITS = {
    company_name: 200,
    tin_number: 50,
    company_address: 500,
    warehouse_address: 500,
    purpose_of_request: 1000,
    description_of_goods: 5000,
    remarks: 5000,
    verification_location: 200,
    other_goods: 500,
    other_document_type: 200,
};

function isRealDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function toArray(value) {
    if (value === undefined || value === null || value === '') return [];
    return Array.isArray(value) ? value : [value];
}

export function validateSubmission(body = {}) {
    const errors = [];

    for (const [field, maxLength] of Object.entries(TEXT_LIMITS)) {
        const value = body[field];
        if (value !== undefined && value !== null && typeof value !== 'string') {
            errors.push(`${field} must be text`);
        } else if (typeof value === 'string' && value.length > maxLength) {
            errors.push(`${field} must be ${maxLength} characters or fewer`);
        }
    }

    for (const field of ['company_name', 'tin_number', 'company_address', 'warehouse_address', 'purpose_of_request', 'description_of_goods']) {
        if (typeof body[field] !== 'string' || !body[field].trim()) {
            errors.push(`${field} is required`);
        }
    }

    if (!['boi_approved', 'non_boi'].includes(body.warehouse_type)) {
        errors.push('warehouse_type must be boi_approved or non_boi');
    }
    if (!isRealDate(body.storage_start_date)) errors.push('storage_start_date must be a valid date in YYYY-MM-DD format');
    if (!isRealDate(body.storage_end_date)) errors.push('storage_end_date must be a valid date in YYYY-MM-DD format');

    let durationDays = null;
    if (isRealDate(body.storage_start_date) && isRealDate(body.storage_end_date)) {
        const start = Date.parse(`${body.storage_start_date}T00:00:00Z`);
        const end = Date.parse(`${body.storage_end_date}T00:00:00Z`);
        if (end < start) {
            errors.push('storage_end_date must be on or after storage_start_date');
        } else {
            durationDays = Math.floor((end - start) / 86400000) + 1;
        }
    }

    const goodsTypes = toArray(body.goods_types);
    if (goodsTypes.some((item) => typeof item !== 'string' || !GOODS_TYPES.has(item))) {
        errors.push('goods_types contains an unsupported value');
    }
    const documentTypes = toArray(body.document_types);
    if (documentTypes.some((item) => typeof item !== 'string' || !DOCUMENT_TYPES.has(item))) {
        errors.push('document_types contains an unsupported value');
    }

    return {
        errors,
        durationDays,
        goodsTypes,
        documentTypes: typeof body.other_document_type === 'string' && body.other_document_type.trim() && !documentTypes.includes('Other')
            ? [...documentTypes, 'Other']
            : documentTypes,
    };
}

const ALLOWED_FILE_TYPES = new Map([
    ['.pdf', 'application/pdf'],
    ['.png', 'image/png'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
]);

export function isAllowedUpload(file) {
    const extension = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf('.'));
    return ALLOWED_FILE_TYPES.get(extension) === file.mimetype;
}

export function hasValidFileSignature(file) {
    const buffer = file.buffer;
    if (!buffer?.length) return false;
    const extension = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf('.'));

    if (extension === '.pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (extension === '.png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (extension === '.jpg' || extension === '.jpeg') {
        return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    return false;
}
