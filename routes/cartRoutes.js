const express = require('express');
const {
  addItemToCart,
  getCart,
  checkoutCart,
  updateCartItem,
  removeItemFromCart,
  clearUserCart,
} = require('../controllers/cartController');
const {
  validate,
  validateObjectId,
  addCartItemSchema,
  updateCartItemSchema,
} = require('../middleware/validate');

const router = express.Router();

// Register specific paths before /:userId so Express doesn't misread them as ids.
router.get('/:userId/checkout', validateObjectId('userId'), checkoutCart);

router.post(
  '/:userId/add',
  validateObjectId('userId'),
  validate(addCartItemSchema),
  addItemToCart
);

router.patch(
  '/:userId/item/:productId',
  validateObjectId('userId'),
  validate(updateCartItemSchema),
  updateCartItem
);

router.delete(
  '/:userId/item/:productId',
  validateObjectId('userId'),
  removeItemFromCart
);

router.delete('/:userId', validateObjectId('userId'), clearUserCart);

router.get('/:userId', validateObjectId('userId'), getCart);

module.exports = router;
