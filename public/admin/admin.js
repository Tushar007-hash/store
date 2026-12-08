const $ = id => document.getElementById(id);
const money = n => "₹" + Number(n).toLocaleString("en-IN");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const catName = slug => (CATEGORIES.find(c => c.slug === slug) || { name: slug }).name;
const adminImg = (u, w, h) => u && u.includes("res.cloudinary.com") && u.includes("/upload/") ? u.replace("/upload/", `/upload/c_fill,w_${w},h_${h},q_auto,f_auto/`) : u;
const TOKEN_KEY = "admin_token";
const getToken = () => sessionStorage.getItem(TOKEN_KEY);

// Calls the API. Sends the admin token, and returns the JSON answer (or throws a readable error).
async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(getToken() ? { Authorization: "Bearer " + getToken() } : {}) },
    });
  } catch { throw new Error("Cannot reach the server. Is it running?"); }
  let data = null;
  try { data = await res.json(); } catch {}
  if (res.status === 401 && path !== "/auth/login") {
    sessionStorage.removeItem(TOKEN_KEY); location.replace("login.html");
    throw new Error("Please sign in again.");
  }
  if (!res.ok) throw new Error((data && data.error) || "Request failed (" + res.status + ")");
  return data;
}

const PAGE = document.body.dataset.page;
if (PAGE === "login") initLogin();
else if (PAGE === "orders") initOrders();
else initDashboard();

/* ---------- Login ---------- */
function initLogin() {
  if (getToken()) return location.replace("dashboard.html");
  $("login-form").onsubmit = async e => {
    e.preventDefault();
    $("err").textContent = ""; $("go").disabled = true;
    try {
      const out = await api("/auth/login", { method: "POST", body: JSON.stringify({ email: $("email").value.trim(), password: $("password").value }) });
      sessionStorage.setItem(TOKEN_KEY, out.token);
      location.replace("dashboard.html");
    } catch (er) { $("err").textContent = er.message; $("go").disabled = false; }
  };
}

/* ---------- Dashboard ---------- */
let editingId = null, formImages = [];

function initDashboard() {
  $("f-cat").innerHTML = CATEGORIES.map(c => `<option value="${c.slug}">${esc(c.name)}</option>`).join("");
  if (!getToken()) return location.replace("login.html");
  api("/auth/me").then(me => { $("who").textContent = me.email; refresh(); }).catch(() => {});
  $("logout").onclick = () => { sessionStorage.removeItem(TOKEN_KEY); location.replace("login.html"); };
  $("q").oninput = renderRows;
  $("add-btn").onclick = () => openForm();
  $("cancel").onclick = $("cancel-x").onclick = () => $("dlg").close();
  $("pform").onsubmit = saveProduct;
  $("f-files").onchange = uploadFiles;
  $("add-url").onclick = () => {
    const u = $("f-url").value.trim();
    if (!/^https?:\/\//i.test(u)) return ($("up-status").textContent = "Enter a full image URL starting with https://");
    formImages.push(u); $("f-url").value = ""; $("up-status").textContent = ""; renderImgs();
  };
}

async function refresh() {
  try { PRODUCTS = await fetchProducts(); $("notice").innerHTML = ""; }
  catch (e) {
    PRODUCTS = [];
    $("notice").innerHTML = `<div class="setup-warn">Could not load products: ${esc(e.message)}<br>Check that the server is running and connected to MongoDB.</div>`;
  }
  renderStats(); renderRows();
}

function renderStats() {
  const out = PRODUCTS.filter(p => p.stock < 1).length, low = PRODUCTS.filter(p => p.stock > 0 && p.stock <= 5).length;
  $("stats").innerHTML = [["Products", PRODUCTS.length], ["Low stock (5 or fewer)", low], ["Sold out", out]]
    .map(([t, n]) => `<div><b>${n}</b><span>${t}</span></div>`).join("");
}

function renderRows() {
  const q = $("q").value.trim().toLowerCase();
  const list = PRODUCTS.filter(p => !q || p.name.toLowerCase().includes(q));
  if (!PRODUCTS.length) {
    $("rows").innerHTML = `<tr><td colspan="6" class="empty-row">No products yet. Click “Add product”, or
      <button class="link-btn" id="seed">add ${SAMPLE_PRODUCTS.length} sample products</button> to try things out.</td></tr>`;
    $("seed").onclick = seedSamples; return;
  }
  $("rows").innerHTML = list.map(p => `<tr>
    <td>${p.images[0] ? `<img class="th" src="${esc(adminImg(p.images[0], 80, 100))}" alt="">` : '<div class="th"></div>'}</td>
    <td><b>${esc(p.name)}</b>${p.featured ? ' <span class="pill-s">Featured</span>' : ""}</td>
    <td>${esc(catName(p.category))}</td>
    <td>${money(p.price)}${p.mrp > p.price ? ` <s class="muted">${money(p.mrp)}</s>` : ""}</td>
    <td class="${p.stock < 1 ? "bad" : p.stock <= 5 ? "warn" : ""}">${p.stock < 1 ? "Sold out" : p.stock}</td>
    <td class="acts"><button class="link-btn" data-e="${p.id}">Edit</button><button class="link-btn danger" data-d="${p.id}">Delete</button></td></tr>`).join("")
    || '<tr><td colspan="6" class="muted">No products match your search.</td></tr>';
  $("rows").querySelectorAll("[data-e]").forEach(b => b.onclick = () => openForm(PRODUCTS.find(p => p.id === b.dataset.e)));
  $("rows").querySelectorAll("[data-d]").forEach(b => b.onclick = () => removeProduct(b.dataset.d));
}

function openForm(p) {
  editingId = p ? p.id : null;
  $("dlg-title").textContent = p ? "Edit product" : "Add product";
  $("f-name").value = p ? p.name : "";
  $("f-cat").value = p ? p.category : CATEGORIES[0].slug;
  $("f-price").value = p ? p.price : "";
  $("f-mrp").value = p && p.mrp > p.price ? p.mrp : "";
  $("f-stock").value = p ? p.stock : 10;
  $("f-desc").value = p ? p.description || "" : "";
  $("f-hl").value = p ? (p.highlights || []).join("\n") : "";
  $("f-feat").checked = !!(p && p.featured);
  formImages = p ? [...(p.images || [])] : [];
  $("form-err").textContent = ""; $("up-status").textContent = ""; $("save").disabled = false;
  renderImgs(); $("dlg").showModal();
}

function renderImgs() {
  $("imgs").innerHTML = formImages.map((u, i) => `<div class="im"><img src="${esc(adminImg(u, 160, 200))}" alt="Image ${i + 1}">
    ${i === 0 ? '<span class="main-tag">Main</span>' : `<button type="button" class="mk" data-main="${i}">Make main</button>`}
    <button type="button" class="rm" data-rm="${i}" aria-label="Remove image">✕</button></div>`).join("");
  $("imgs").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { formImages.splice(+b.dataset.rm, 1); renderImgs(); });
  $("imgs").querySelectorAll("[data-main]").forEach(b => b.onclick = () => { formImages.unshift(formImages.splice(+b.dataset.main, 1)[0]); renderImgs(); });
}

async function uploadFiles(e) {
  const files = [...e.target.files]; e.target.value = "";
  if (!files.length) return;
  if (CLOUDINARY.cloudName.startsWith("PASTE") || CLOUDINARY.uploadPreset.startsWith("PASTE"))
    return ($("up-status").textContent = "Image upload is not set up. Add your Cloudinary details in js/config.js, or paste an image URL instead.");
  $("save").disabled = true;
  for (const [i, f] of files.entries()) {
    if (formImages.length >= 6) { $("up-status").textContent = "You can add up to 6 images."; break; }
    if (f.size > 8 * 1024 * 1024) { $("up-status").textContent = `${f.name} is larger than 8 MB.`; continue; }
    $("up-status").textContent = `Uploading ${i + 1} of ${files.length}…`;
    try {
      const fd = new FormData(); fd.append("file", f); fd.append("upload_preset", CLOUDINARY.uploadPreset);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`, { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error && json.error.message || "Upload failed");
      formImages.push(json.secure_url); renderImgs();
    } catch (er) { $("up-status").textContent = "Upload failed: " + er.message; $("save").disabled = false; return; }
  }
  $("up-status").textContent = ""; $("save").disabled = false;
}

async function saveProduct(e) {
  e.preventDefault();
  const price = Math.round(+$("f-price").value), mrpRaw = Math.round(+$("f-mrp").value || 0), stock = Math.round(+$("f-stock").value);
  const err = m => ($("form-err").textContent = m);
  if (!$("f-name").value.trim()) return err("Enter a product name.");
  if (!(price > 0)) return err("Enter a selling price above 0.");
  if (mrpRaw && mrpRaw < price) return err("Original price must be higher than the selling price, or leave it empty.");
  if (!(stock >= 0)) return err("Stock cannot be negative.");
  const data = {
    name: $("f-name").value.trim(), category: $("f-cat").value, price, mrp: mrpRaw || price, stock,
    description: $("f-desc").value.trim(), highlights: $("f-hl").value.split("\n").map(s => s.trim()).filter(Boolean),
    images: formImages, featured: $("f-feat").checked,
  };
  $("save").disabled = true; err("");
  try {
    if (editingId) await api("/products/" + editingId, { method: "PUT", body: JSON.stringify(data) });
    else await api("/products", { method: "POST", body: JSON.stringify(data) });
    $("dlg").close(); toast(editingId ? "Product updated" : "Product added"); await refresh();
  } catch (er) {
    err("Could not save: " + er.message);
    $("save").disabled = false;
  }
}

async function removeProduct(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!confirm(`Delete “${p.name}”? This cannot be undone.`)) return;
  try { await api("/products/" + id, { method: "DELETE" }); toast("Product deleted"); await refresh(); }
  catch (er) { alert("Could not delete: " + er.message); }
}

async function seedSamples() {
  if (!confirm(`Add ${SAMPLE_PRODUCTS.length} sample products?`)) return;
  try {
    await api("/products/bulk", { method: "POST", body: JSON.stringify({ products: SAMPLE_PRODUCTS }) });
    toast("Sample products added"); await refresh();
  } catch (er) { alert("Could not add: " + er.message); }
}

function toast(msg) {
  let t = $("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2000);
}

/* ---------- Orders ---------- */
let ORDERS = [], orderTab = "all";
const STATUS_LIST = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
const PAY_LIST = ["pending", "paid", "failed"];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const when = d => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function initOrders() {
  if (!getToken()) return location.replace("login.html");
  api("/auth/me").then(me => { $("who").textContent = me.email; loadOrders(); }).catch(() => {});
  $("logout").onclick = () => { sessionStorage.removeItem(TOKEN_KEY); location.replace("login.html"); };
  $("odlg").addEventListener("click", e => { if (e.target === $("odlg")) $("odlg").close(); });
}

async function loadOrders() {
  try { ORDERS = await api("/orders"); $("notice").innerHTML = ""; }
  catch (e) { ORDERS = []; $("notice").innerHTML = `<div class="setup-warn">Could not load orders: ${esc(e.message)}</div>`; }
  renderOrders();
}

function renderOrders() {
  const count = s => s === "all" ? ORDERS.length : ORDERS.filter(o => o.orderStatus === s).length;
  $("tabs").innerHTML = ["all", ...STATUS_LIST].map(s =>
    `<button class="tab ${orderTab === s ? "on" : ""}" data-t="${s}">${cap(s)} <span>${count(s)}</span></button>`).join("");
  $("tabs").querySelectorAll("[data-t]").forEach(b => b.onclick = () => { orderTab = b.dataset.t; renderOrders(); });

  const list = ORDERS.filter(o => orderTab === "all" || o.orderStatus === orderTab);
  $("rows").innerHTML = list.map(o => `<tr>
    <td><b>${esc(o.orderNumber)}</b><div class="muted small">${when(o.createdAt)}</div></td>
    <td>${esc(o.customer.name)}<div class="muted small">${esc(o.customer.phone)} · ${esc(o.customer.city)}</div></td>
    <td>${money(o.total)}<div class="muted small">${o.items.reduce((n, i) => n + i.qty, 0)} item(s)</div></td>
    <td>${o.paymentMethod}<div><span class="badge-s pay-${o.paymentStatus}">${cap(o.paymentStatus)}</span></div></td>
    <td><select class="st st-${o.orderStatus}" data-s="${o.id}" aria-label="Order status">${STATUS_LIST.map(s => `<option value="${s}" ${s === o.orderStatus ? "selected" : ""}>${cap(s)}</option>`).join("")}</select></td>
    <td><button class="link-btn" data-v="${o.id}">Details</button></td></tr>`).join("")
    || `<tr><td colspan="6" class="empty-row">${ORDERS.length ? "No orders with this status." : "No orders yet. They will appear here when customers check out."}</td></tr>`;
  $("rows").querySelectorAll("[data-s]").forEach(sel => sel.onchange = () => changeStatus(sel.dataset.s, { orderStatus: sel.value }));
  $("rows").querySelectorAll("[data-v]").forEach(b => b.onclick = () => showOrder(b.dataset.v));
}

async function changeStatus(id, patch) {
  try {
    const updated = await api("/orders/" + id, { method: "PATCH", body: JSON.stringify(patch) });
    ORDERS = ORDERS.map(o => o.id === id ? updated : o);
    toast("Order updated");
  } catch (e) { alert(e.message); }
  renderOrders();
  if ($("odlg").open) showOrder(id);
}

function showOrder(id) {
  const o = ORDERS.find(x => x.id === id), c = o.customer;
  $("od").innerHTML = `
    <div class="dlg-head"><h2>${esc(o.orderNumber)}</h2><button class="link-btn" id="od-x">Close</button></div>
    <p class="muted small">Placed ${when(o.createdAt)}</p>
    <div class="od-grid">
      <div><h3>Customer</h3><p>${esc(c.name)}<br><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>${c.email ? `<br>${esc(c.email)}` : ""}</p>
        <h3>Deliver to</h3><p>${esc(c.address)}<br>${esc(c.city)}, ${esc(c.state)} ${esc(c.pincode)}</p>
        ${o.note ? `<h3>Customer note</h3><p>${esc(o.note)}</p>` : ""}</div>
      <div><h3>Items</h3>${o.items.map(i => `<div class="od-line"><span>${esc(i.name)} × ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join("")}
        <div class="od-line"><span>Shipping</span><span>${o.shipping ? money(o.shipping) : "Free"}</span></div>
        <div class="od-line od-total"><span>Total (${o.paymentMethod})</span><span>${money(o.total)}</span></div>
        <h3>Payment status</h3>
        <select id="od-pay">${PAY_LIST.map(s => `<option value="${s}" ${s === o.paymentStatus ? "selected" : ""}>${cap(s)}</option>`).join("")}</select></div>
    </div>`;
  $("od-x").onclick = () => $("odlg").close();
  $("od-pay").onchange = e => changeStatus(id, { paymentStatus: e.target.value });
  if (!$("odlg").open) $("odlg").showModal();
}
