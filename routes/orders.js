const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");
const Order = require("../models/Order");
const Product = require("../models/Product");
const requireAdmin = require("../middleware/auth");
const shop = require("../config/shop");

const router = express.Router();

const orderLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many orders from this connection. Please try again later." },
});

const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const text = v => (typeof v === "string" ? v.trim() : "");

function makeOrderNumber() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to avoid mix-ups
  let s = "KZ-";
  for (let i = 0; i < 6; i++) s += chars[crypto.randomInt(chars.length)];
  return s;
}

// Checks the customer's details and returns clean values (or an error message)
function readCustomer(c) {
  c = c || {};
  const name = text(c.name), address = text(c.address), city = text(c.city), state = text(c.state), email = text(c.email).toLowerCase();
  const phone = text(c.phone).replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
  const pincode = text(c.pincode);
  if (name.length < 2 || name.length > 80) return { error: "Enter your full name." };
  if (!/^[6-9]\d{9}$/.test(phone)) return { error: "Enter a valid 10-digit mobile number." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address, or leave it empty." };
  if (address.length < 5 || address.length > 200) return { error: "Enter your full address (house, street, area)." };
  if (city.length < 2 || city.length > 60) return { error: "Enter your city." };
  if (state.length < 2 || state.length > 60) return { error: "Enter your state." };
  if (!/^[1-9]\d{5}$/.test(pincode)) return { error: "Enter a valid 6-digit pincode." };
  return { value: { name, phone, email, address, city, state, pincode } };
}

// Public: place an order. Prices and totals are always worked out here from the database,
// never taken from the browser.
router.post("/", orderLimiter, async (req, res, next) => {
  const reserved = []; // stock we have taken so far, so we can give it back if something fails
  try {
    const cust = readCustomer(req.body.customer);
    if (cust.error) return bad(res, cust.error);
    if (req.body.paymentMethod !== "COD") return bad(res, "Only Cash on Delivery is available right now.");

    // Merge repeated products and check quantities
    const wanted = new Map();
    const raw = Array.isArray(req.body.items) ? req.body.items : [];
    if (!raw.length || raw.length > 30) return bad(res, "Your cart is empty.");
    for (const it of raw) {
      const id = it && String(it.productId);
      const qty = Number(it && it.qty);
      if (!mongoose.isValidObjectId(id) || !Number.isInteger(qty) || qty < 1) return bad(res, "Some cart items are invalid.");
      wanted.set(id, (wanted.get(id) || 0) + qty);
    }

    const products = await Product.find({ _id: { $in: [...wanted.keys()] } });
    const byId = new Map(products.map(p => [String(p.id), p]));
    for (const [id, qty] of wanted) {
      const p = byId.get(id);
      if (!p) return bad(res, "A product in your cart is no longer available. Please review your cart.", 409);
      if (qty > shop.MAX_QTY_PER_ITEM) return bad(res, `You can order at most ${shop.MAX_QTY_PER_ITEM} of "${p.name}".`);
    }

    // Take the stock one product at a time. The "stock >= qty" check and the subtraction happen
    // in one database step, so two people cannot both buy the last item.
    for (const [id, qty] of wanted) {
      const ok = await Product.findOneAndUpdate({ _id: id, stock: { $gte: qty } }, { $inc: { stock: -qty } }, { new: true });
      if (!ok) {
        const p = byId.get(id);
        for (const r of reserved) await Product.updateOne({ _id: r.id }, { $inc: { stock: r.qty } });
        return bad(res, p.stock > 0 ? `Only ${p.stock} of "${p.name}" left. Please update your cart.` : `"${p.name}" just sold out. Please update your cart.`, 409);
      }
      reserved.push({ id, qty });
    }

    const items = [...wanted].map(([id, qty]) => {
      const p = byId.get(id);
      return { product: p._id, name: p.name, price: p.price, qty, image: (p.images && p.images[0]) || "" };
    });
    const subtotal = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0));
    const shipping = subtotal >= shop.FREE_SHIPPING_MIN ? 0 : shop.SHIPPING_FEE;

    let order;
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      try {
        order = await new Order({
          orderNumber: makeOrderNumber(), customer: cust.value, items, subtotal, shipping, total: subtotal + shipping,
          paymentMethod: "COD", note: text(req.body.note).slice(0, 300),
        }).save();
      } catch (err) { if (err.code !== 11000) throw err; } // 11000 = order number already used, try another
    }
    if (!order) throw new Error("Could not create an order number");
    res.status(201).json(order);
  } catch (err) {
    for (const r of reserved) { try { await Product.updateOne({ _id: r.id }, { $inc: { stock: r.qty } }); } catch {} }
    next(err);
  }
});

// Admin: list orders (newest first), optionally only one status
router.get("/", requireAdmin, async (req, res, next) => {
  try {
    const filter = Order.ORDER_STATUSES.includes(req.query.status) ? { orderStatus: req.query.status } : {};
    res.json(await Order.find(filter).sort({ createdAt: -1 }).limit(300));
  } catch (err) { next(err); }
});

// Admin: change an order's status
router.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Order not found", 404);
    const order = await Order.findById(req.params.id);
    if (!order) return bad(res, "Order not found", 404);

    const { orderStatus, paymentStatus } = req.body;
    if (orderStatus !== undefined && !Order.ORDER_STATUSES.includes(orderStatus)) return bad(res, "Unknown order status.");
    if (paymentStatus !== undefined && !Order.PAYMENT_STATUSES.includes(paymentStatus)) return bad(res, "Unknown payment status.");

    if (orderStatus && orderStatus !== order.orderStatus) {
      if (order.orderStatus === "cancelled") return bad(res, "A cancelled order cannot be reopened. Ask the customer to order again.");
      if (orderStatus === "cancelled") { // give the stock back
        for (const it of order.items) await Product.updateOne({ _id: it.product }, { $inc: { stock: it.qty } });
      }
      order.orderStatus = orderStatus;
      // Cash on delivery is paid when it is delivered
      if (orderStatus === "delivered" && order.paymentMethod === "COD" && order.paymentStatus === "pending") order.paymentStatus = "paid";
    }
    if (paymentStatus) order.paymentStatus = paymentStatus;
    res.json(await order.save());
  } catch (err) { next(err); }
});

module.exports = router;
