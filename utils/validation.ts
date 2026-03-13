/**
 * Input validation utilities for production
 */

export const Validation = {
  /**
   * Validate email format
   */
  isValidEmail: (email: string): boolean => {
    if (!email || typeof email !== 'string') return false;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email.trim());
  },

  /**
   * Validate username (alphanumeric, underscore, hyphen, 3-20 chars)
   */
  isValidUsername: (username: string): boolean => {
    if (!username || typeof username !== 'string') return false;
    const trimmed = username.trim();
    if (trimmed.length < 3 || trimmed.length > 20) return false;
    const usernameRegex = /^[a-zA-Z0-9_-]+$/;
    return usernameRegex.test(trimmed);
  },

  /**
   * Validate password (min 6 characters)
   */
  isValidPassword: (password: string): boolean => {
    if (!password || typeof password !== 'string') return false;
    return password.length >= 6;
  },

  /**
   * Sanitize string input (remove dangerous characters)
   */
  sanitizeString: (input: string, maxLength: number = 1000): string => {
    if (!input || typeof input !== 'string') return '';
    return input
      .trim()
      .slice(0, maxLength)
      .replace(/[<>]/g, ''); // Remove potential HTML tags
  },

  /**
   * Validate time format (HH:mm)
   */
  isValidTime: (time: string): boolean => {
    if (!time || typeof time !== 'string') return false;
    const timeRegex = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
    return timeRegex.test(time);
  },

  /**
   * Validate date format (YYYY-MM-DD)
   */
  isValidDate: (date: string): boolean => {
    if (!date || typeof date !== 'string') return false;
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) return false;
    const parsedDate = new Date(date);
    return !isNaN(parsedDate.getTime());
  },

  /**
   * Validate task name (non-empty, max 100 chars)
   */
  isValidTaskName: (name: string): boolean => {
    if (!name || typeof name !== 'string') return false;
    const trimmed = name.trim();
    return trimmed.length > 0 && trimmed.length <= 100;
  },
};
