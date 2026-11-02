require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const app = require("./app");
const Admin = require("./models/Admin");

const { MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
const PORT = process.env.PORT || 3000;

function fail(msg) { console.error("\nSetup problem: " + msg + "\nOpen the .env file and fix it (see README.md).\n"); process.exit(1); }

if (!MONGODB_URI) fail("MONGODB_URI is missing.");
if (!JWT_SECRET || JWT_SECRET.length < 16) fail("JWT_SECRET is missing or too short (use at least 16 random characters).");
if (!ADMIN_EMAIL) fail("ADMIN_EMAIL is missing.");

// Creates your admin account the first time the server starts
async function ensureAdmin() {
  const email = ADMIN_EMAIL.trim().toLowerCase();
  if (await Admin.findOne({ email })) return;
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) fail("ADMIN_PASSWORD is missing or shorter than 8 characters.");
  await Admin.create({ email, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12) });
  console.log("Admin account created for " + email);
}

(async () => {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected");
    await ensureAdmin();
    app.listen(PORT, () => console.log(`Store running at http://localhost:${PORT}  (admin: http://localhost:${PORT}/admin/)`));
  } catch (err) {
    console.error("\nCould not start: " + err.message);
    console.error("Check MONGODB_URI in .env, your Atlas username/password, and Atlas > Network Access.\n");
    process.exit(1);
  }
})();
