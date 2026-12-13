// Keep APP_VERSION equal to VERSION in sw.js (tools/check.py verifies this).
export const APP_VERSION = '0.21.0';

// IndexedDB schema version and backup-file schema version.
// Bump only together with a new migration in js/db.js.
export const SCHEMA_VERSION = 1;

export const BACKUP_FORMAT = 'family-english-backup';
export const BACKUP_MAX_BYTES = 25 * 1024 * 1024;
