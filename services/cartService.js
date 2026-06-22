const Cart = require('../models/Cart');
const AppError = require('../utils/AppError');

// Carts are created on first interaction — no empty carts sitting around for inactive users.
const getOrCreateCart = async (userId) => {
  const existing = await Cart.findOne({ userId });

  if (existing) {
    return existing;
  }

  return Cart.create({ userId, items: [] });
};

const findCartByUserId = async (userId) => Cart.findOne({ userId });

const upsertItem = async (cart, { productId, productName, price, quantity }) => {
  const existingIndex = cart.items.findIndex((item) => item.productId === productId);

  if (existingIndex !== -1) {
    // Same product again — merge quantity and refresh price/name in case they changed.
    const line = cart.items[existingIndex];
    line.quantity += quantity;
    line.price = price;
    line.productName = productName;
  } else {
    cart.items.push({ productId, productName, price, quantity });
  }

  return cart.save();
};

const removeItemByProductId = async (cart, productId) => {
  const itemIndex = cart.items.findIndex((item) => item.productId === productId);

  if (itemIndex === -1) {
    throw new AppError(`Item with productId "${productId}" not found in cart`, 404);
  }

  cart.items.splice(itemIndex, 1);
  return cart.save();
};

const updateItemByProductId = async (cart, productId, updates) => {
  const item = cart.items.find((line) => line.productId === productId);

  if (!item) {
    throw new AppError(`Item with productId "${productId}" not found in cart`, 404);
  }

  if (updates.quantity !== undefined) item.quantity = updates.quantity;
  if (updates.price !== undefined) item.price = updates.price;
  if (updates.productName !== undefined) item.productName = updates.productName;

  return cart.save();
};

const clearCart = async (cart) => {
  cart.items = [];
  return cart.save();
};

module.exports = {
  getOrCreateCart,
  findCartByUserId,
  upsertItem,
  removeItemByProductId,
  updateItemByProductId,
  clearCart,
};
