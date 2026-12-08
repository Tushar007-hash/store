# Kartzy Store (Node.js + Express + MongoDB)

An ecommerce store. The website is plain HTML, CSS and JavaScript. The backend is a Node.js and Express
server that stores data in MongoDB Atlas with Mongoose. The admin panel lets the owner sign in and add,
edit and delete products. Customers browse products, search, sort and use the cart.

## How it fits together
```
Browser (HTML/CSS/JS in public/)  --->  Express API (server.js, routes/)  --->  MongoDB Atlas
                                          |- /api/products   products (anyone can read, only admin can change)
                                          |- /api/orders     customers place orders, admin manages them
                                          |- /api/auth       admin login (bcrypt password check, JWT token)
```
- `models/` Mongoose schemas (Product, Order, Admin). Validation lives here.
- `routes/` the API endpoints. `middleware/auth.js` protects admin-only routes.
- `public/` the website and admin panel. `public/js/db.js` calls the API.

## Setup
1. **Install Node.js 18 or newer** (https://nodejs.org). Check with `node -v`.
2. **MongoDB Atlas** (free):
   - Create a free cluster (M0).
   - Database Access > Add New Database User. Choose a username and password (remember them).
   - Network Access > Add IP Address. For local testing choose "Allow access from anywhere" (0.0.0.0/0).
   - Database > Connect > Drivers. Copy the connection string.
3. In this folder, copy `.env.example` to a new file named `.env` and fill it in:
   - `MONGODB_URI`: the connection string. Replace `USERNAME` and `PASSWORD`, and put `/kartzy` before the `?`.
     If your password has special characters like `@` or `#`, URL-encode them (for example `@` becomes `%40`).
   - `JWT_SECRET`: any long random text (16+ characters).
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD`: your admin login (password 8+ characters).
4. Install and run:
   ```
   npm install
   npm start
   ```
   You should see `MongoDB connected` and `Store running at http://localhost:3000`.
5. Open http://localhost:3000 for the store and http://localhost:3000/admin/ for the admin panel.
   On the first start the admin account is created from `.env`.
6. In the admin, click "add 33 sample products", or "Add product" to create your own.

## Orders (Phase 3: Cash on Delivery)
- Customers add items to the cart, click "Check out", fill in delivery details and place a COD order.
- The server works out prices and totals itself from MongoDB (it never trusts prices sent from the browser),
  takes the stock in one safe step, and saves the order with a number like `KZ-7H3K9P`.
- Free shipping at or above the amount set in `config/shop.js` (default 499, otherwise 49).
- Admin > Orders shows every order. Change an order's status (pending, confirmed, shipped, delivered, cancelled).
  Cancelling gives the stock back. A COD order becomes "paid" when you mark it delivered.
- Online payment (Razorpay) is the next phase.

## Product photos
Photo uploads use Cloudinary from the browser. Cloud name and upload preset are in `public/js/config.js`
(use an UNSIGNED preset, and never put your API secret in any file). You can also paste an image URL.

## Security notes
- `.env` is listed in `.gitignore`. Never upload it to GitHub.
- Passwords are stored as bcrypt hashes. Admin routes need a signed token. Login attempts are rate limited.
- The API only accepts known product fields and validates them with Mongoose.

## Putting it online
GitHub Pages cannot run a Node server. Host this whole folder on a Node host such as Render or Railway,
set the same values from `.env` as environment variables there, and in Atlas allow the host to connect.
If you host the website somewhere else, set `API_BASE` in `public/js/config.js` to the server address.

## Troubleshooting
- `Could not start ... bad auth`: wrong Atlas username or password in `MONGODB_URI`.
- `Could not start ... ENOTFOUND` or timeout: check the cluster address and Atlas Network Access.
- Admin page says "Cannot reach the server": `npm start` is not running.
