const morgan = require('morgan');

// Dev-friendly logs locally; compact single-line logs in production.
const format = process.env.NODE_ENV === 'production' ? 'combined' : 'dev';

module.exports = morgan(format);
