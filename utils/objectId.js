const mongoose = require('mongoose');

/**
 * Stricter than mongoose.isValid alone — rejects strings that look
 * like numbers but aren't real 24-char hex ObjectIds.
 */
const isValidObjectId = (id) =>
  mongoose.Types.ObjectId.isValid(id) &&
  String(new mongoose.Types.ObjectId(id)) === String(id);

module.exports = { isValidObjectId };
