const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const Admin = require("../models/Admin");
const requireAdmin = require("../middleware/auth");

const router = express.Router();

// At most 10 login attempts per 15 minutes from one address (slows down password guessing)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many attempts. Please wait 15 minutes and try again." },
});

// A throwaway hash so a wrong email takes about as long as a wrong password
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!email || !password) return res.status(400).json({ error: "Enter your email and password." });

    const admin = await Admin.findOne({ email });
    const ok = await bcrypt.compare(password, admin ? admin.passwordHash : DUMMY_HASH);
    if (!admin || !ok) return res.status(401).json({ error: "Wrong email or password." });

    const token = jwt.sign({ sub: String(admin.id), email: admin.email }, process.env.JWT_SECRET, { expiresIn: "8h" });
    res.json({ token, email: admin.email });
  } catch (err) { next(err); }
});

router.get("/me", requireAdmin, (req, res) => res.json({ email: req.admin.email }));

module.exports = router;
