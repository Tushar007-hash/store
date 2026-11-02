// Data layer: talks to the Node/Express/MongoDB API.
const API = API_BASE + "/api";

// Throws on error (the admin uses this so problems are visible).
async function fetchProducts() {
  const res = await fetch(API + "/products");
  if (!res.ok) throw new Error("Server error (" + res.status + ")");
  return res.json();
}

// Used by the storefront.
async function loadProducts() {
  try { PRODUCTS = await fetchProducts(); }
  catch (e) { console.error("Could not load products:", e); PRODUCTS = []; }
}
