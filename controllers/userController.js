const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { getUsersPaginated } = require('../services/userService');

const createUser = asyncHandler(async (req, res) => {
  const user = await User.create(req.body);

  res.status(201).json({
    success: true,
    data: user,
  });
});

const getUsers = asyncHandler(async (req, res) => {
  const { users, pagination } = await getUsersPaginated(req.query);

  res.status(200).json({
    success: true,
    count: users.length,
    pagination,
    data: users,
  });
});

module.exports = {
  createUser,
  getUsers,
};
