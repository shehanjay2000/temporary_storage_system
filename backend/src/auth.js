import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET ;
if (process.env.NODE_ENV === 'production' &&
    (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET === 'your_jwt_secret_key')) {
    throw new Error('Set JWT_SECRET to a unique random value of at least 32 characters in production');
}

export const hashPassword = (plain) => bcrypt.hash(plain, 10);
export const checkPassword = (plain, hash) => bcrypt.compare(plain, hash);

export const issueToken = (user) => 
    jwt.sign(
        { id: user.id, role: user.role, name: user.name, token_version: user.token_version ?? 0},
          JWT_SECRET,
        { expiresIn: '12h' }
    );

export function hasValidTokenVersion(payload, userRow) {
    if (!payload || !userRow) return false;
    return Number(payload.token_version ?? -1) === Number(userRow.token_version ?? -1);
}

function readCookie(req, name) {
    const cookies = req.headers.cookie?.split(';') ?? [];
    const cookie = cookies.find((item) => item.trim().startsWith(`${name}=`));
    if (!cookie) return null;

    try {
        return decodeURIComponent(cookie.trim().slice(name.length + 1));
    } catch {
        return null;
    }
}

// Verifies the JWT on every request and attaches req.user
export async function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ')
        ? header.slice(7)
        : readCookie(req, 'auth_token');
    if (!token) return res.status(401).json({error: 'unauthorized'});

    try {
        const payload = jwt.verify(token, JWT_SECRET);
        const { rows } = await query('SELECT id, name, role, must_change_password, token_version FROM users WHERE id = $1', [payload.id]);
        if (!rows.length) return res.status(401).json({ error: 'Session user no longer exists' });
        if (!hasValidTokenVersion(payload, rows[0])) {
            return res.status(401).json({ error: 'Session has expired. Please log in again.' });
        }
        req.user = { ...payload, id: rows[0].id, name: rows[0].name, role: rows[0].role, must_change_password: rows[0].must_change_password };
        next();
    } 
    catch (error) {
        if (error.name !== 'JsonWebTokenError' && error.name !== 'TokenExpiredError' && error.name !== 'NotBeforeError') {
            return next(error);
        }
        return res.status(401).json({error: 'Invalid or expired session'});
    }
} 

// Session discovery is allowed to continue when the browser has no valid session.
export async function optionalAuth(req, _res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ')
        ? header.slice(7)
        : readCookie(req, 'auth_token');
    if (!token) return next();

    try {
        const payload = jwt.verify(token, JWT_SECRET);
        const { rows } = await query('SELECT id, name, role, must_change_password, token_version FROM users WHERE id = $1', [payload.id]);
        if (rows.length) {
            if (!hasValidTokenVersion(payload, rows[0])) {
                return next();
            }
            req.user = { ...payload, id: rows[0].id, name: rows[0].name, role: rows[0].role, must_change_password: rows[0].must_change_password };
        }
        return next();
    } catch (error) {
        if (error.name !== 'JsonWebTokenError' && error.name !== 'TokenExpiredError' && error.name !== 'NotBeforeError') {
            return next(error);
        }
        return next();
    }
}

export function requireRole(...roles) {
    return (req, res, next) => {
        if (req.user?.must_change_password) {
            return res.status(403).json({ error: 'You must change your temporary password before continuing', code: 'PASSWORD_CHANGE_REQUIRED' });
        }
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({error: 'unauthorized'});
        }
           next();
    };
}

export async function revokeUserSessions(queryFn, userId) {
    if (!Number.isInteger(userId) || userId < 1) {
        throw new Error('A valid user ID is required to revoke sessions');
    }

    await queryFn(
        `UPDATE users
         SET token_version = COALESCE(token_version, 0) + 1
         WHERE id = $1`,
        [userId]
    );
}

export function buildAuditLogQuery({ action, entityType, userId, limit = 25 }) {
    const whereClauses = [];
    const params = [];

    if (action) {
        whereClauses.push('action = $' + (params.push(action)));
    }
    if (entityType) {
        whereClauses.push('entity_type = $' + (params.push(entityType)));
    }
    if (userId) {
        whereClauses.push('actor_user_id = $' + (params.push(Number(userId))));
    }

    const whereClause = whereClauses.length ? ` WHERE ${whereClauses.join(' AND ')}` : '';
    params.push(Number(limit));

    return {
        sql: `SELECT id, actor_user_id, action, entity_type, entity_id, details, created_at
              FROM audit_logs
              ${whereClause}
              ORDER BY created_at DESC
              LIMIT $${params.length}`,
        params,
    };
}

