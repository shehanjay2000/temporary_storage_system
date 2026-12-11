export async function createAuditLog(queryFn, { actorUserId, action, entityType, entityId, details = {} }) {
    if (typeof queryFn !== 'function') {
        throw new TypeError('A query function is required to create an audit log');
    }
    if (!action || !entityType) {
        throw new Error('action and entityType are required to create an audit log');
    }

    await queryFn(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, $4, $5)`,
        [actorUserId ?? null, action, entityType, entityId ?? null, details]
    );
}
