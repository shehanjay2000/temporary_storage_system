import {Router} from 'express';
import {rateLimit,ipKeyGenerator} from 'express-rate-limit'; 
import {query} from '../db.js';
import {checkPassword, issueToken, optionalAuth, revokeUserSessions} from '../auth.js';
import {requireAuth, hashPassword} from '../auth.js';

const router = Router();

const getClientKey = (req) => {
    const forwardedFor = req.headers['x-forwarded-for'];
    if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
        return forwardedFor.split(',')[0].trim();
    }
    return ipKeyGenerator(req.ip);
};

const sameSite = (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase();
const secureCookie = process.env.NODE_ENV === 'production' || sameSite === 'none';
const cookieOptions = {
    httpOnly: true,
    secure: secureCookie,
    sameSite,
    path: '/',
};

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again later.' },
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${getClientKey(req)}:${(req.body.email || '').toLowerCase()}`,
});

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

router.post('/login', loginLimiter, async (req,res) => {
    const {email, password} = req.body;
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }
    const {rows} = await query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user || !(await checkPassword(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    const persistentCookie = req.body.remember === true ? { maxAge: 12 * 60 * 60 * 1000 } : {};
    res.cookie('auth_token', issueToken(user), { ...cookieOptions, ...persistentCookie });
    return res.json({  user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            company_name: user.company_name,
            must_change_password: user.must_change_password
        }
    });
});

router.get('/me', optionalAuth, async (req, res) => {
    if (!req.user) return res.json({ user: null });
    const { rows } = await query('SELECT id, name, email, role, company_name, must_change_password FROM users WHERE id = $1', [req.user.id]);
    if (rows.length === 0) {
        res.clearCookie('auth_token', cookieOptions);
        return res.json({ user: null });
    }
    return res.json({ user: rows[0] });
});

router.post('/logout', requireAuth, async (req, res) => {
    await revokeUserSessions(query, req.user.id);
    res.clearCookie('auth_token', cookieOptions);
    return res.status(204).end();
});

const changePasswordLimiter = rateLimit({
    windowMs: 30 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many password-change attempts. Please try again later.' },
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${getClientKey(req)}:${req.user?.id ?? (req.body.email || 'anonymous')}`,
});

router.post("/change-password", requireAuth, changePasswordLimiter, async (req, res) => {
  const { current_password, new_password } = req.body;

  if (!current_password || !new_password) {
    return res.status(400).json({ error: "Current and new password are required" });
  }
  if (new_password.length < 8) {
    return res.status(400).json({ error: "New password must be at least 8 characters" });
  }

  const { rows } = await query("SELECT password_hash FROM users WHERE id = $1", [req.user.id]);
  const user = rows[0];
  if (!user || !(await checkPassword(current_password, user.password_hash))) {
    return res.status(401).json({ error: "Current password is incorrect" });
  }

  const password_hash = await hashPassword(new_password);
  await query(
    "UPDATE users SET password_hash = $1, must_change_password = false, token_version = COALESCE(token_version, 0) + 1 WHERE id = $2",
    [password_hash, req.user.id]
  );

  res.json({ message: "Password changed successfully" });
});


router.get('/notifications', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT id, type, title, message, is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [req.user.id]
  );

  res.json({ notifications: rows });
});


router.patch('/notifications/:id/read', requireAuth, async (req, res) => {
  const { id } = req.params;

  const { rows } = await query(
    `UPDATE notifications
     SET is_read = true
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [id, req.user.id]
  );

  if (!rows.length) {
    return res.status(404).json({ error: 'Notification not found' });
  }

  res.json({ success: true });
});

export default router;