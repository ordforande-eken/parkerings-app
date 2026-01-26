import pool from '../config/database.js';

/**
 * Logga en ändring i audit log
 */
export async function logAudit(userId, action, entityType, entityId, oldValues = null, newValues = null, req = null) {
  try {
    await pool.execute(
      `INSERT INTO audit_log (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        action,
        entityType,
        entityId,
        oldValues ? JSON.stringify(oldValues) : null,
        newValues ? JSON.stringify(newValues) : null,
        req?.ip || req?.connection?.remoteAddress || null,
        req?.get('user-agent') || null
      ]
    );
  } catch (error) {
    console.error('❌ Error logging audit:', error);
    // Fortsätt även om audit logging misslyckas
  }
}
