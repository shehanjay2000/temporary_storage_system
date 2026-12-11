import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { createDownloadToken, getDocumentPath, uploadDocument, verifyDownloadToken } from '../storage.js';
import { createNotification } from '../notification.js';
import { createAuditLog } from '../audit.js';
import { hasValidFileSignature, isAllowedUpload, validateSubmission } from '../submissionValidation.js';
import { canAccessSubmissionDocument } from '../documentAccess.js';

const router = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 10 },
    fileFilter(_req, file, callback) {
        if (!isAllowedUpload(file)) {
            return callback(new Error('Unsupported document type. Upload PDF, PNG, or JPEG files only.'));
        }
        callback(null, true);
    },
})


// Company submission 
router.post
    ("/", requireAuth, requireRole("company"),
        upload.array("documents", 10),
        async (req, res) => {
            if (!req.files?.length) {
                return res.status(400).json({ error: "At least one supporting document is required" });
            }
            const validation = validateSubmission(req.body);
            if (validation.errors.length) {
                return res.status(400).json({ error: 'Please correct the submission fields.', details: validation.errors });
            }
            if (req.files.some((file) => !hasValidFileSignature(file))) {
                return res.status(400).json({ error: 'A document does not match its file type. Upload valid PDF, PNG, or JPEG files.' });
            }
            const {
                company_name,
                tin_number,
                company_address,
                warehouse_type,
                warehouse_address,
                other_goods,
                purpose_of_request,
                description_of_goods,
                storage_start_date,
                storage_end_date,
                remarks,
                verification_location,
                other_document_type,
            } = req.body;
            const selectedGoodsTypes = validation.goodsTypes;
            const selectedDocumentTypes = validation.documentTypes;
            const { rows } = await query(
                `INSERT INTO submissions (
                    company_id, goods_description, storage_duration_days, applicant_company_name,
                    tin_number, company_address, warehouse_type, warehouse_address, goods_types,
                    other_goods, purpose_of_request, description_of_goods, storage_start_date,
                    storage_end_date, remarks, verification_location, document_types, other_document_type
                ) VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18
                ) RETURNING id`,
                [
                    req.user.id,
                    description_of_goods.trim(),
                    validation.durationDays,
                    company_name || null,
                    tin_number || null,
                    company_address || null,
                    warehouse_type || null,
                    warehouse_address || null,
                    selectedGoodsTypes,
                    other_goods || null,
                    purpose_of_request || null,
                    description_of_goods.trim(),
                    storage_start_date || null,
                    storage_end_date || null,
                    remarks || null,
                    verification_location || null,
                    selectedDocumentTypes,
                    other_document_type?.trim() || null,
                ]
            );
            const submissionId = rows[0].id;

            await createAuditLog(query, {
                actorUserId: req.user.id,
                action: 'submission_created',
                entityType: 'submission',
                entityId: submissionId,
                details: {
                    company_id: req.user.id,
                    goods_description: description_of_goods.trim(),
                    storage_duration_days: validation.durationDays,
                    warehouse_type: warehouse_type || null
                }
            });

            for (const file of req.files || []) {

                const key = `submissions/${submissionId}/${randomUUID()}${extname(file.originalname)}`;
                await uploadDocument(key, file.buffer, file.mimetype);
                await query(
                    `INSERT INTO documents (submission_id, original_name, storage_key)
                VALUES ($1, $2, $3)`,
                    [submissionId, file.originalname, key]
                );
            }

            await createNotification({
              userId: req.user.id,
              type: 'submission_submitted',
              title: 'Submission received',
              message: 'Your request has been submitted and is pending review.'
            });

            const { rows: adminRows } = await query(
                `SELECT id FROM users WHERE role = 'admin'`
            );
            const { rows: firstOfficerRows } = await query(
                `SELECT id FROM users WHERE role = 'first_officer'`
            );

            for (const admin of adminRows) {
                await createNotification({
                    userId: admin.id,
                    type: 'submission_submitted',
                    title: 'New submission',
                    message: `A new application was submitted by ${req.user.name}.`
                });
            }

            for (const firstOfficer of firstOfficerRows) {
                await createNotification({
                    userId: firstOfficer.id,
                    type: 'submission_submitted',
                    title: 'Review queue update',
                    message: `A new storage request is waiting for review and assignment.`
                });
            }

            return res.json({ id: submissionId, status: "submitted" });
        }
    );


// company : view own submissions
router.get
    ("/mine", requireAuth, requireRole("company"),
        async (req, res) => {
            const { rows } = await query(
                `SELECT s.id, s.status, s.goods_description, s.storage_duration_days, s.applicant_company_name,
            s.tin_number, s.company_address, s.warehouse_type, s.warehouse_address, s.goods_types, s.other_goods,
            s.purpose_of_request, s.description_of_goods, s.storage_start_date, s.storage_end_date, s.remarks,
            s.verification_location, s.document_types, s.other_document_type, s.created_at, s.final_decision,
            s.final_officer_notes,
            COALESCE(
              (SELECT json_agg(json_build_object('id', d.id, 'original_name', d.original_name)
                                ORDER BY d.uploaded_at)
               FROM documents d
               WHERE d.submission_id = s.id),
              '[]'
            ) AS documents
            FROM submissions s WHERE s.company_id = $1 ORDER BY s.created_at DESC`,
                [req.user.id]
            );
            res.json(rows);
        }
    );

// First officer: queue of new submissions
router.get
    ("/queue", requireAuth, requireRole("first_officer"),
        async (req, res) => {
            const { rows } = await query(
                `SELECT s.*,
            u.company_name,
            u.name AS company_contact,
            COALESCE(
              (SELECT json_agg(json_build_object('id', d.id, 'original_name', d.original_name)
                                ORDER BY d.uploaded_at)
               FROM documents d
               WHERE d.submission_id = s.id),
              '[]'
            ) AS documents
     FROM submissions s
     JOIN users u ON u.id = s.company_id
     WHERE s.status = 'submitted'
     ORDER BY s.created_at ASC`
    );
            res.json(rows);
        }
    );

// First officer: list documents for one submission (before assigning)

router.get
    ("/:id/documents", requireAuth, requireRole("first_officer", "admin"),
        async (req,res) => {
            const { id } = req.params;
            const { rows:subRows } = await query (
                `SELECT id FROM submissions WHERE ID = $1 AND status = 'submitted'`,
                [id]
            );
            if (subRows.length === 0) {
                return res.status(404).json({ error: "Submission not found or not in a reviewable state" });
            }
            const { rows } = await query (
                `SELECT id, original_name, uploaded_at FROM documents WHERE submission_id = $1 ORDER BY uploaded_at ASC`,
                [id]
            );
            res.json(rows);
        }
    );


// First officer: review + assign a final officer
router.post
    ("/:id/assign", requireAuth, requireRole("first_officer"),
        async (req, res) => {
            const { id } = req.params;
            const { final_officer_id, notes } = req.body;

            // Confirm the chosen user is actually a final officer
            const officerCheck = await query(
                "SELECT id FROM users WHERE id = $1 AND role = 'final_officer'", [final_officer_id]
            );
            if (officerCheck.rows.length === 0) {
                return res.status(400).json({ error: "Selected user is not a final officer" });
            }

            // Only allow assignment while nothing has been assigned yet —
            // this is what makes the assignment a one-way, locked step.
            const { rows } = await query(
                `UPDATE submissions
                    SET status = 'assigned',
                        first_officer_id = $1,
                        first_officer_notes = $2,
                        first_reviewed_at = now(),
                        final_officer_id = $3,
                        assigned_at = now(),
                        updated_at = now()
                    WHERE id = $4 AND status = 'submitted' AND final_officer_id IS NULL
                    RETURNING id`,
                [req.user.id, notes || null, final_officer_id, id]
            );

            if (rows.length === 0) {
                return res.status(409).json({ error: "Already assigned or not in a reviewable state"});
            }

            await createNotification({
                userId: final_officer_id,
                type: 'submission_assigned',
                title: 'New assigned submission',
                message: 'You have been assigned a new submission for review.'
            });

            await createAuditLog(query, {
                actorUserId: req.user.id,
                action: 'submission_assigned',
                entityType: 'submission',
                entityId: Number(id),
                details: {
                    final_officer_id,
                    notes: notes || null,
                    assigned_by: req.user.id
                }
            });

            return res.json({ id, status: "assigned" });

        }
    );


// Final officer: view assigned submissions
router.get
    ("/assigned-to-me", requireAuth, requireRole("final_officer"),
        async(req, res) => {
            const { rows } = await query (
                `SELECT s.*,
              u.company_name,
              u.name AS company_contact,
              COALESCE(
                (SELECT json_agg(json_build_object('id', d.id, 'original_name', d.original_name)
                                  ORDER BY d.uploaded_at)
                 FROM documents d
                 WHERE d.submission_id = s.id),
                '[]'
              ) AS documents
            FROM submissions s
            JOIN users u ON u.id = s.company_id
            WHERE s.status = 'assigned' AND s.final_officer_id = $1
            ORDER BY s.assigned_at ASC`,
            [req.user.id]
        );
        res.json(rows);
    }
);

// Final officer: approve or reject assigned submissions
router.post
    ("/:id/decision", requireAuth, requireRole("final_officer"),
        async (req, res) => { 
            const { id } = req.params;
            const { decision, notes } = req.body;

            if (!['approved', 'rejected'].includes(decision)) {
                return res.status(400).json({ error: "Decision must be 'approved' or 'rejected'" });
            }
            const { rows } = await query (
                `UPDATE submissions
                SET status = $1,
                final_decision = $1,
                final_officer_notes = $2,
                final_reviewed_at = now(),
                updated_at = now()
                WHERE id = $3 AND status = 'assigned' AND final_officer_id = $4
                RETURNING id, company_id`,
                [decision, notes || null, id, req.user.id]
            );
            if (rows.length === 0) {
                return res.status(409).json({ error: "Not assigned to you or already decided" });
            }

            const companyId = rows[0].company_id;
            const decisionText = decision === 'approved' ? 'approved' : 'rejected';

            await createNotification({
                userId: companyId,
                type: `submission_${decision}`,
                title: `Submission ${decisionText}`,
                message: `Your submission has been ${decisionText}.`
            });

            await createAuditLog(query, {
                actorUserId: req.user.id,
                action: 'submission_decision',
                entityType: 'submission',
                entityId: Number(id),
                details: {
                    company_id: companyId,
                    decision,
                    notes: notes || null
                }
            });

            return res.json({ id, status: decision });

        }
);


// Time-limited download link for a document
router.get
    ("/documents/:docId/url", requireAuth, requireRole("company", "first_officer", "final_officer", "admin"),
        async (req, res) => {
            const { rows } = await query (
                 `SELECT d.id, s.status, s.company_id, s.first_officer_id, s.final_officer_id
                FROM documents d
                JOIN submissions s ON s.id = d.submission_id
                WHERE d.id = $1`,
                [req.params.docId]
            );
            if (rows.length === 0) {
                return res.status(404).json({ error: "Document not found" });
            }
            const doc = rows[0];
            if (!canAccessSubmissionDocument(req.user, doc)) {
                return res.status(403).json({ error: "You do not have permission to access this document" });
            }

            const token = createDownloadToken(doc.id);
            const url = `${req.protocol}://${req.get('host')}/submissions/documents/${doc.id}/download?token=${encodeURIComponent(token)}`;
            res.json({ url });

        }
    );

// Download using the short-lived token returned by the URL endpoint.
router.get("/documents/:docId/download", requireAuth, requireRole("company", "first_officer", "final_officer", "admin"), async (req, res) => {
    let payload;
    try {
        payload = verifyDownloadToken(req.query.token);
    } catch {
        return res.status(401).json({ error: "Invalid or expired download link" });
    }

    if (String(payload.documentId) !== req.params.docId) {
        return res.status(403).json({ error: "Invalid download token" });
    }

    const { rows } = await query(
        `SELECT d.original_name, d.storage_key, s.status, s.company_id, s.first_officer_id, s.final_officer_id
         FROM documents d
         JOIN submissions s ON s.id = d.submission_id
         WHERE d.id = $1`,
        [req.params.docId]
    );
    if (rows.length === 0) {
        return res.status(404).json({ error: "Document not found" });
    }
    if (!canAccessSubmissionDocument(req.user, rows[0])) {
        return res.status(403).json({ error: "You do not have permission to access this document" });
    }

    return res.download(getDocumentPath(rows[0].storage_key), rows[0].original_name, (error) => {
        if (error && !res.headersSent) {
            res.status(error.statusCode || 500).json({ error: "Unable to download document" });
        }
    });
});

export default router;





