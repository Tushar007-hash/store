const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const requireAdmin = require("../middleware/auth");

const router = express.Router();

// Only these fields can be set from a request (stops people sending extra fields)
const FIELDS = ["name", "category", "price", "mrp", "stock", "description", "highlights", "images", "featured"];
const pick = body => Object.fromEntries(FIELDS.filter(k => body && body[k] !== undefined).map(k => [k, body[k]]));

// Public: list all products
router.get("/", async (req, res, next) => {
  try { res.json(await Product.find().sort({ createdAt: 1 })); }
  catch (err) { next(err); }
});

// Admin: add many products at once (used by the "Add sample products" button)
router.post("/bulk", requireAdmin, async (req, res, next) => {
  try {
    const list = Array.isArray(req.body.products) ? req.body.products : [];
    if (!list.length || list.length > 100) return res.status(400).json({ error: "Send between 1 and 100 products." });
    const created = await Product.insertMany(list.map(pick));
    res.status(201).json({ added: created.length });
  } catch (err) { next(err); }
});

// Public: one product
router.get("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Product not found" });
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  } catch (err) { next(err); }
});

// Admin: create
router.post("/", requireAdmin, async (req, res, next) => {
  try { res.status(201).json(await new Product(pick(req.body)).save()); }
  catch (err) { next(err); }
});

// Admin: update
router.put("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Product not found" });
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    product.set(pick(req.body));
    res.json(await product.save());
  } catch (err) { next(err); }
});

// Admin: delete
router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Product not found" });
    const gone = await Product.findByIdAndDelete(req.params.id);
    if (!gone) return res.status(404).json({ error: "Product not found" });
    res.json({ deleted: true });
  } catch (err) { next(err); }
});

module.exports = router;
