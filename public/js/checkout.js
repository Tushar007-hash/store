/* ---------- Checkout (Cash on Delivery) ---------- */
const STATES = ["Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Andaman and Nicobar Islands","Chandigarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Jammu and Kashmir","Ladakh","Lakshadweep","Puducherry"];

async function loadShopRules() {
  try { const r = await fetch(API + "/config"); if (r.ok) return await r.json(); } catch {}
  return { FREE_SHIPPING_MIN: 499, SHIPPING_FEE: 49 }; // same defaults as the server (the server decides the real amount)
}

function initCheckout() { runCheckout(); }

async function runCheckout() {
  const root = $("checkout-page");
  const rules = await loadShopRules();

  // Make the cart match what is really in stock
  let notes = [];
  for (const line of getCart()) {
    const p = PRODUCTS.find(x => x.id === line.id);
    if (!p || p.stock < 1) { removeFromCart(line.id); notes.push(`“${p ? p.name : "An item"}” is no longer available and was removed.`); }
    else if (line.qty > p.stock) { setQty(line.id, p.stock); notes.push(`Only ${p.stock} of “${p.name}” left, so we updated the quantity.`); }
  }
  const cart = getCart();
  if (!cart.length) {
    root.innerHTML = `<div class="empty-page"><h1>Your cart is empty</h1><p class="muted">Add something you like, then come back to check out.</p><a class="btn" href="collection.html">Continue shopping</a></div>`;
    return;
  }

  const subtotal = cartTotal();
  const shipping = subtotal >= rules.FREE_SHIPPING_MIN ? 0 : rules.SHIPPING_FEE;
  const total = subtotal + shipping;
  const lines = cart.map(i => {
    const p = PRODUCTS.find(x => x.id === i.id);
    return `<div class="s-line"><div class="s-img"><img src="${pimg(p, 0, 120, 150)}" alt=""><span>${i.qty}</span></div>
      <div class="s-name">${esc(p.name)}</div><div class="s-price">${money(p.price * i.qty)}</div></div>`;
  }).join("");

  root.innerHTML = `
    <h1 class="page-title">Checkout</h1>
    ${notes.length ? `<div class="notice">${notes.map(esc).join("<br>")}</div>` : ""}
    <form id="co-form" class="co-grid" novalidate>
      <div class="co-main">
        <section class="co-card"><h2>Delivery details</h2>
          <div class="f-grid">
            <label class="full">Full name<input name="name" autocomplete="name" required maxlength="80"></label>
            <label>Mobile number<input name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit number" required></label>
            <label><span>Email <small>(optional)</small></span><input name="email" type="email" autocomplete="email"></label>
            <label class="full">Address<textarea name="address" rows="2" autocomplete="street-address" placeholder="House no., street, area" required maxlength="200"></textarea></label>
            <label>City<input name="city" autocomplete="address-level2" required maxlength="60"></label>
            <label>Pincode<input name="pincode" inputmode="numeric" autocomplete="postal-code" maxlength="6" required></label>
            <label class="full">State<select name="state" autocomplete="address-level1" required><option value="">Select state</option>${STATES.map(s => `<option>${s}</option>`).join("")}</select></label>
            <label class="full"><span>Order note <small>(optional)</small></span><input name="note" maxlength="300" placeholder="Anything we should know?"></label>
          </div>
        </section>
        <section class="co-card"><h2>Payment</h2>
          <label class="pay-opt on"><input type="radio" name="pay" value="COD" checked><span><b>Cash on Delivery</b><small>Pay in cash when your order arrives.</small></span></label>
          <label class="pay-opt off"><input type="radio" name="pay" value="ONLINE" disabled><span><b>Pay online</b><small>UPI, cards and net banking. Coming soon.</small></span></label>
        </section>
      </div>
      <aside class="co-side"><section class="co-card sticky"><h2>Order summary</h2>
        <div class="s-lines">${lines}</div>
        <div class="row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
        <div class="row"><span>Shipping</span><span>${shipping ? money(shipping) : "Free"}</span></div>
        ${shipping ? `<p class="note">Add ${money(rules.FREE_SHIPPING_MIN - subtotal)} more for free shipping.</p>` : ""}
        <div class="row total"><span>Total</span><strong>${money(total)}</strong></div>
        <p id="co-err" class="err" role="alert"></p>
        <button class="btn block" id="place">Place order</button>
        <p class="note center-note">By placing the order you agree to our terms and refund policy.</p>
      </section></aside>
    </form>`;

  const form = $("co-form");
  form.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(form), v = k => String(f.get(k) || "").trim();
    const err = m => { $("co-err").textContent = m; };
    const phone = v("phone").replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
    if (v("name").length < 2) return err("Enter your full name.");
    if (!/^[6-9]\d{9}$/.test(phone)) return err("Enter a valid 10-digit mobile number.");
    if (v("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email"))) return err("Enter a valid email address, or leave it empty.");
    if (v("address").length < 5) return err("Enter your full address.");
    if (v("city").length < 2) return err("Enter your city.");
    if (!/^[1-9]\d{5}$/.test(v("pincode"))) return err("Enter a valid 6-digit pincode.");
    if (!v("state")) return err("Select your state.");
    err(""); $("place").disabled = true; $("place").textContent = "Placing order…";
    try {
      const res = await fetch(API + "/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: "COD", note: v("note"),
          customer: { name: v("name"), phone, email: v("email"), address: v("address"), city: v("city"), state: v("state"), pincode: v("pincode") },
          items: getCart().map(i => ({ productId: i.id, qty: i.qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) { await loadProducts(); err(data.error + " Reload this page to see your updated cart."); }
        else err(data.error || "Could not place your order. Please try again.");
        $("place").disabled = false; $("place").textContent = "Place order"; return;
      }
      sessionStorage.setItem("last_order", JSON.stringify(data));
      saveCart([]);
      location.href = "order-confirmation.html";
    } catch {
      err("Cannot reach the store right now. Check your internet and try again.");
      $("place").disabled = false; $("place").textContent = "Place order";
    }
  };
}

/* ---------- Order confirmation ---------- */
function initConfirmation() {
  const root = $("confirmation");
  let o = null;
  try { o = JSON.parse(sessionStorage.getItem("last_order")); } catch {}
  if (!o) {
    root.innerHTML = `<div class="empty-page"><h1>No recent order found</h1><p class="muted">If you just placed an order, you will receive a call or message from us shortly.</p><a class="btn" href="index.html">Back to the store</a></div>`;
    return;
  }
  const c = o.customer;
  root.innerHTML = `
    <div class="done">
      <div class="tick" aria-hidden="true">✓</div>
      <h1>Thank you, ${esc(c.name.split(" ")[0])}!</h1>
      <p class="muted">Your order is placed. Keep your order number handy.</p>
      <div class="onum">Order number <b>${esc(o.orderNumber)}</b></div>
    </div>
    <div class="co-grid done-grid">
      <section class="co-card"><h2>What happens next</h2>
        <ol class="steps"><li>We confirm your order, usually by phone or message.</li><li>Your items are packed and shipped within 3-5 working days.</li><li>You pay <b>${money(o.total)}</b> in cash when it arrives.</li></ol>
        <h2 class="h2-gap">Delivering to</h2>
        <p>${esc(c.name)}<br>${esc(c.address)}<br>${esc(c.city)}, ${esc(c.state)} ${esc(c.pincode)}<br>Mobile: ${esc(c.phone)}</p>
        <p class="muted small">Payment: Cash on Delivery</p>
      </section>
      <aside class="co-card"><h2>Order summary</h2>
        <div class="s-lines">${o.items.map(i => `<div class="s-line"><div class="s-name">${esc(i.name)} <span class="muted">× ${i.qty}</span></div><div class="s-price">${money(i.price * i.qty)}</div></div>`).join("")}</div>
        <div class="row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
        <div class="row"><span>Shipping</span><span>${o.shipping ? money(o.shipping) : "Free"}</span></div>
        <div class="row total"><span>Total</span><strong>${money(o.total)}</strong></div>
      </aside>
    </div>
    <p class="center-note"><a class="btn" href="collection.html">Continue shopping</a></p>`;
}
