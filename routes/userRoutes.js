const express = require('express');
const { createUser, getUsers } = require('../controllers/userController');
const {
  validate,
  validateQuery,
  createUserSchema,
  paginationSchema,
} = require('../middleware/validate');

const router = express.Router();

router.post('/', validate(createUserSchema), createUser);
router.get('/', validateQuery(paginationSchema), getUsers);

module.exports = router;
