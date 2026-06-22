const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { buildCartSummary } = require('../utils/cartSummary');
const { getUserById } = require('../services/userService');
const {
  getOrCreateCart,
  findCartByUserId,
  upsertItem,
  removeItemByProductId,
  updateItemByProductId,
  clearCart,
} = require('../services/cartService');
const { applyPromotion, EMPTY_CHECKOUT } = require('../services/promotionService');

const addItemToCart = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  await getUserById(userId);

  const cart = await getOrCreateCart(userId);
  const updatedCart = await upsertItem(cart, req.body);

  res.status(200).json({
    success: true,
    data: updatedCart,
    summary: buildCartSummary(updatedCart.items),
  });
});

const getCart = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  await getUserById(userId);
  const cart = await getOrCreateCart(userId);

  res.status(200).json({
    success: true,
    data: cart,
    summary: buildCartSummary(cart.items),
  });
});

const checkoutCart = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  await getUserById(userId);

  const cart = await findCartByUserId(userId);

  if (!cart || cart.items.length === 0) {
    return res.status(200).json(EMPTY_CHECKOUT);
  }

  res.status(200).json(applyPromotion(cart.items));
});

const updateCartItem = asyncHandler(async (req, res) => {
  const { userId, productId } = req.params;

  await getUserById(userId);

  const cart = await findCartByUserId(userId);

  if (!cart) {
    throw new AppError('Cart not found', 404);
  }

  const updatedCart = await updateItemByProductId(cart, productId, req.body);

  res.status(200).json({
    success: true,
    message: 'Cart item updated',
    data: updatedCart,
    summary: buildCartSummary(updatedCart.items),
  });
});

// Feature X — every real cart needs a way to drop items before checkout.
const removeItemFromCart = asyncHandler(async (req, res) => {
  const { userId, productId } = req.params;

  await getUserById(userId);

  const cart = await findCartByUserId(userId);

  if (!cart) {
    throw new AppError('Cart not found', 404);
  }

  const updatedCart = await removeItemByProductId(cart, productId);

  res.status(200).json({
    success: true,
    message: 'Item removed from cart',
    data: updatedCart,
    summary: buildCartSummary(updatedCart.items),
  });
});

const clearUserCart = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  await getUserById(userId);

  const cart = await findCartByUserId(userId);

  if (!cart) {
    throw new AppError('Cart not found', 404);
  }

  const updatedCart = await clearCart(cart);

  res.status(200).json({
    success: true,
    message: 'Cart cleared',
    data: updatedCart,
    summary: buildCartSummary(updatedCart.items),
  });
});

module.exports = {
  addItemToCart,
  getCart,
  checkoutCart,
  updateCartItem,
  removeItemFromCart,
  clearUserCart,
};
