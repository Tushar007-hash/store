const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");

const app = express();
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.use("/api/auth", require("./routes/auth"));
app.use("/api/products", require("./routes/products"));
app.use("/api/orders", require("./routes/orders"));
app.get("/api/config", (req, res) => {
  const { FREE_SHIPPING_MIN, SHIPPING_FEE, MAX_QTY_PER_ITEM } = require("./config/shop");
  res.json({ FREE_SHIPPING_MIN, SHIPPING_FEE, MAX_QTY_PER_ITEM });
});
app.get("/api/health", (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));
app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

// The website itself (HTML, CSS, JS, images) is served from the public folder
app.use(express.static(path.join(__dirname, "public")));

// Error handler: turns problems into clear JSON messages
app.use((err, req, res, next) => {
  if (err.name === "ValidationError") {
    return res.status(400).json({ error: Object.values(err.errors)[0].message });
  }
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

module.exports = app;
