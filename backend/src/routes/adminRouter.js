import { Router } from 'express';
import { hashPassword, requireAuth, requireRole, buildAuditLogQuery } from '../auth.js';
import { query } from '../db.js';
import { createAuditLog } from '../audit.js';

const router = Router();
const roles = ['company', 'first_officer', 'final_officer', 'admin'];

router.use(requireAuth, requireRole('admin'));

router.get('/users', async (_req, res) => {
    const { rows } = await query(
        `SELECT id, name, email, role, company_name, must_change_password, created_at
         FROM users ORDER BY created_at DESC, id DESC`
    );
    res.json(rows);
});

router.post('/users', async (req, res) => {
    const { name, email, password, role, company_name } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.trim() ||
        typeof password !== 'string' || !password || !role) {
        return res.status(400).json({ error: 'Name, email, password, and role are required' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).json({ error: 'Enter a valid email address' });
    }
    if (!roles.includes(role)) {
        return res.status(400).json({ error: 'Invalid user role' });
    }
    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ error: 'Password must be 8 to 72 bytes long' });
    }

    try {
        const { rows } = await query(
            `INSERT INTO users (name, email, password_hash, role, company_name, must_change_password)
             VALUES ($1, $2, $3, $4, $5, true) 
             RETURNING id, name, email, role, company_name, must_change_password, created_at`,
            [name.trim(), email.trim().toLowerCase(), await hashPassword(password), role,
                role === 'company' ? company_name?.trim() || null : null]
        );

        const createdUser = rows[0];
        await createAuditLog(query, {
            actorUserId: req.user.id,
            action: 'user_created',
            entityType: 'user',
            entityId: createdUser.id,
            details: {
                email: createdUser.email,
                role: createdUser.role,
                company_name: createdUser.company_name || null
            }
        });

        return res.status(201).json(createdUser);
    } catch (error) {
        if (error.code === '23505') return res.status(409).json({ error: 'An account with this email already exists' });
        throw error;
    }
});

router.patch('/users/:id', async (req, res) => {
    const userId = Number(req.params.id);
    const { name, email, role, company_name, password } = req.body;
    if (!Number.isInteger(userId) || userId < 1) return res.status(400).json({ error: 'Invalid user ID' });
    if (role !== undefined && !roles.includes(role)) return res.status(400).json({ error: 'Invalid user role' });
    if (name !== undefined && (typeof name !== 'string' || !name.trim())) return res.status(400).json({ error: 'Name cannot be empty' });
    if (email !== undefined && (typeof email !== 'string' || !email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
        return res.status(400).json({ error: 'Enter a valid email address' });
    }
    if (password !== undefined && (typeof password !== 'string' || (password.length > 0 && (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)))) {
        return res.status(400).json({ error: 'Password must be 8 to 72 bytes long' });
    }

    const currentResult = await query('SELECT id, role FROM users WHERE id = $1', [userId]);
    if (!currentResult.rows.length) return res.status(404).json({ error: 'User not found' });
    const current = currentResult.rows[0];
    const nextRole = role ?? current.role;
    if (userId === Number(req.user.id) && nextRole !== 'admin') {
        return res.status(409).json({ error: 'You cannot change your own administrator role' });
    }
    if (current.role === 'admin' && nextRole !== 'admin') {
        const { rows } = await query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'");
        if (rows[0].count <= 1) return res.status(409).json({ error: 'Cannot remove the last administrator' });
    }

    try {
        const passwordHash = password ? await hashPassword(password) : null;
        const { rows } = await query(
            `UPDATE users SET
                name = COALESCE($1, name),
                email = COALESCE($2, email),
                role = COALESCE($3, role),
                company_name = CASE WHEN $3 = 'company' THEN COALESCE($4, company_name)
                                    WHEN $3 IS NOT NULL THEN NULL ELSE company_name END,
                password_hash = COALESCE($5, password_hash),
                must_change_password = CASE WHEN $5 IS NOT NULL THEN true ELSE must_change_password END,
                token_version = CASE WHEN $5 IS NOT NULL THEN COALESCE(token_version, 0) + 1 ELSE token_version END
             WHERE id = $6
             RETURNING id, name, email, role, company_name, must_change_password, created_at`,
            [name === undefined ? null : name.trim(), email === undefined ? null : email.trim().toLowerCase(),
                role ?? null, company_name === undefined ? null : company_name.trim() || null,
                passwordHash, userId]
        );

        const updatedUser = rows[0];
        await createAuditLog(query, {
            actorUserId: req.user.id,
            action: 'user_updated',
            entityType: 'user',
            entityId: updatedUser.id,
            details: {
                email: updatedUser.email,
                role: updatedUser.role,
                company_name: updatedUser.company_name || null,
                password_changed: Boolean(password)
            }
        });

        return res.json(updatedUser);
    } catch (error) {
        if (error.code === '23505') return res.status(409).json({ error: 'An account with this email already exists' });
        throw error;
    }
});

router.delete('/users/:id', async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId < 1) return res.status(400).json({ error: 'Invalid user ID' });
    if (userId === Number(req.user.id)) return res.status(409).json({ error: 'You cannot delete your own account' });
    const { rows: userRows } = await query('SELECT role FROM users WHERE id = $1', [userId]);
    if (!userRows.length) return res.status(404).json({ error: 'User not found' });
    if (userRows[0].role === 'admin') {
        const { rows } = await query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'");
        if (rows[0].count <= 1) return res.status(409).json({ error: 'Cannot delete the last administrator' });
    }
    try {
        await query('DELETE FROM users WHERE id = $1', [userId]);

        await createAuditLog(query, {
            actorUserId: req.user.id,
            action: 'user_deleted',
            entityType: 'user',
            entityId: userId,
            details: {
                deleted_role: userRows[0].role
            }
        });

        return res.status(204).end();
    } catch (error) {
        if (error.code === '23503') return res.status(409).json({ error: 'This account is referenced by submissions and cannot be deleted' });
        throw error;
    }
});

router.get('/submissions', async (_req, res) => {
    const { rows } = await query(
        `SELECT s.*, company.name AS company_contact, company.email AS company_email,
            company.company_name,
                first_officer.name AS first_officer_name,
                final_officer.name AS final_officer_name,
                COALESCE((SELECT json_agg(json_build_object(
                    'id', d.id, 'original_name', d.original_name
                ) ORDER BY d.uploaded_at) FROM documents d WHERE d.submission_id = s.id), '[]') AS documents
         FROM submissions s
         JOIN users company ON company.id = s.company_id
         LEFT JOIN users first_officer ON first_officer.id = s.first_officer_id
         LEFT JOIN users final_officer ON final_officer.id = s.final_officer_id
         ORDER BY s.created_at DESC`
    );
    res.json(rows);
});

router.get('/audit-logs', async (req, res) => {
    const limit = Number(req.query.limit ?? 25);
    const validLimit = Number.isInteger(limit) && limit > 0 && limit <= 100 ? limit : 25;
    const { sql, params } = buildAuditLogQuery({
        action: req.query.action || undefined,
        entityType: req.query.entity_type || undefined,
        userId: req.query.user_id || undefined,
        limit: validLimit,
    });

    const { rows } = await query(sql, params);
    res.json(rows);
});
export default router;










