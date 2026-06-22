/**
 * Operational errors we expect and want to return to the client
 * (e.g. "user not found") — as opposed to unexpected crashes.
 */
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
  }
}

module.exports = AppError;
