// src/services/notifications.js
// Helper for consistent error notification formatting with error codes

/**
 * Format error object for user-facing toast notifications
 * Ensures error code is displayed in (code NNNN) format when available
 * @param {Error|Object} err - Error object with optional code property
 * @returns {string} Formatted error message with code suffix
 */
export function formatErrorForToast(err) {
  const code = err?.code;
  const suffix = code ? ` (code ${code})` : '';
  const message = err?.message || err?.getUserMessage?.() || 'Unexpected error';
  return `${message}${suffix}`;
}

/**
 * Add notification to the system
 * This is a stub that should be replaced with your actual notification system
 * @param {string} message - Notification message
 * @param {string} level - Notification level ('info', 'success', 'warning', 'error')
 */
export function addNotification(message, level = 'info') {
  // This should be replaced with actual notification system integration
  // For now, just log to console
  console[level === 'error' ? 'error' : 'log'](`[${level.toUpperCase()}] ${message}`);
}

