const Joi = require('joi');
const { isValidObjectId } = require('../utils/objectId');

const runValidation = (schema, source, label = 'body') => {
  const { error, value } = schema.validate(source, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    return {
      failed: true,
      response: {
        success: false,
        message: 'Validation Failed',
        errors: error.details.map((detail) => detail.message),
      },
    };
  }

  return { failed: false, value, label };
};

const validate = (schema) => (req, res, next) => {
  const result = runValidation(schema, req.body);

  if (result.failed) {
    return res.status(400).json(result.response);
  }

  req.body = result.value;
  next();
};

const validateQuery = (schema) => (req, res, next) => {
  const result = runValidation(schema, req.query);

  if (result.failed) {
    return res.status(400).json(result.response);
  }

  req.query = result.value;
  next();
};

const validateObjectId = (paramName = 'id') => (req, res, next) => {
  const id = req.params[paramName];

  if (!isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: `Invalid ${paramName}: ${id}`,
    });
  }

  next();
};

const createUserSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'name is required',
    'any.required': 'name is required',
  }),
  email: Joi.string().trim().email().required().messages({
    'string.email': 'email must be a valid email address',
    'any.required': 'email is required',
  }),
});

const paginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
});

const addCartItemSchema = Joi.object({
  productId: Joi.string().trim().min(1).required().messages({
    'string.empty': 'productId is required',
    'any.required': 'productId is required',
  }),
  productName: Joi.string().trim().min(1).required().messages({
    'string.empty': 'productName is required',
    'any.required': 'productName is required',
  }),
  price: Joi.number().positive().required().messages({
    'number.positive': 'price must be greater than 0',
    'any.required': 'price is required',
  }),
  quantity: Joi.number().integer().min(1).required().messages({
    'number.min': 'quantity must be at least 1',
    'any.required': 'quantity is required',
  }),
});

const updateCartItemSchema = Joi.object({
  quantity: Joi.number().integer().min(1).required().messages({
    'number.min': 'quantity must be at least 1',
    'any.required': 'quantity is required',
  }),
  price: Joi.number().positive().messages({
    'number.positive': 'price must be greater than 0',
  }),
  productName: Joi.string().trim().min(1).messages({
    'string.empty': 'productName cannot be empty',
  }),
}).min(1).messages({
  'object.min': 'At least one field (quantity, price, or productName) is required',
});

module.exports = {
  validate,
  validateQuery,
  validateObjectId,
  createUserSchema,
  paginationSchema,
  addCartItemSchema,
  updateCartItemSchema,
};
