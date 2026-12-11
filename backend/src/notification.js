import { query } from './db.js';

export async function createNotification({ userId, type, title, message }) {
  if (!userId) return;

  await query(
    `INSERT INTO notifications (user_id, type, title, message)
     VALUES ($1, $2, $3, $4)`,
    [userId, type, title, message]
  );
}