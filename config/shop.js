// Shop rules used by the server (the checkout page reads the same numbers from /api/config).
module.exports = {
  FREE_SHIPPING_MIN: 499, // orders at or above this subtotal ship free
  SHIPPING_FEE: 49,       // otherwise this is charged
  MAX_QTY_PER_ITEM: 10,
};
