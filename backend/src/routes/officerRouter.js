import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

// Populates the first officer's "assign to" dropdown
router.get('/final', requireAuth, requireRole("first_officer", "admin"),
    async (req, res) => {
        const { rows } = await query(
            "SELECT id,name FROM users WHERE role = 'final_officer' ORDER BY name"
        );
        res.json(rows);
    }
);

export default router;