# Adaptive E-Commerce Cart Engine

A shopping cart backend built with **Node.js**, **Express**, and **MongoDB** — designed for the Node.js Backend Intern assessment.

Each user gets their own cart. Add items, update quantities, remove things you don't want, and checkout with automatic tier-based discounts. Nothing fancy on the frontend — this is the API layer that would power one.

> For architecture decisions, schema rationale, and trade-offs, see [`DESIGN.md`](./DESIGN.md).

---

## What this does

- **One cart per user** — users never see each other's items
- **Smart add-to-cart** — adding the same product again bumps the quantity instead of duplicating the line
- **Tiered discounts at checkout** — Bronze, Silver, Gold based on cart value
- **Input validation** — bad requests get a clear 400 with a list of what's wrong
- **Feature X** — remove individual items from a cart (because a real cart needs that)

On top of the core requirements, I also added rate limiting, request logging, security headers, cart summaries, item updates, clear-cart, and paginated user listing.

---

## Tech stack

| Tool | Why it's here |
|------|---------------|
| Node.js + Express | API server |
| MongoDB + Mongoose | Store users and carts |
| Joi | Validate request bodies before they hit the database |
| Helmet | Basic security headers |
| Morgan | Log incoming requests |
| express-rate-limit | Stop API abuse |
| dotenv + cors | Config and cross-origin support |

---

## Getting started

### You'll need

- Node.js 18+
- MongoDB running locally (or a MongoDB Atlas connection string)

### Setup

```bash
cd "Shopping cart"
npm install
cp .env.example .env    # Windows: copy .env.example .env
npm start
```

For auto-restart while coding:

```bash
npm run dev
```

Make sure MongoDB is running first. If you use Compass, connect to `mongodb://127.0.0.1:27017`.

### Environment variables

```env
MONGO_URI=mongodb://127.0.0.1:27017/cartdb
PORT=5000
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
```

| Variable | What it does | Default |
|----------|--------------|---------|
| `MONGO_URI` | Where MongoDB lives | `mongodb://127.0.0.1:27017/cartdb` |
| `PORT` | Which port the server listens on | `5000` |
| `RATE_LIMIT_WINDOW_MS` | Rate limit time window | 15 minutes |
| `RATE_LIMIT_MAX` | Max requests per IP in that window | `100` |

Server runs at **http://localhost:5000**

Quick sanity check — open in browser or run:

```bash
curl http://localhost:5000/health
```

---

## How users and carts are kept separate

Every cart route includes a `userId` in the URL. That ID is the user's MongoDB `_id`.

- One user → one cart (enforced by a unique index on `Cart.userId`)
- Controllers always filter by `userId` — no cross-user data leaks
- Invalid IDs are rejected before hitting the database

There's no JWT auth in this version (out of scope for the assessment). In a real app, you'd verify the logged-in user matches the `userId` in the request.

---

## Database schemas

### Users (`users`)

| Field | Type | Notes |
|-------|------|-------|
| `name` | String | Required, max 100 chars |
| `email` | String | Required, unique |
| `createdAt` / `updatedAt` | Date | Auto-managed |

### Carts (`carts`)

| Field | Type | Notes |
|-------|------|-------|
| `userId` | ObjectId → User | One cart per user |
| `items` | Array | Embedded line items |
| `items[].productId` | String | e.g. `"P101"` |
| `items[].productName` | String | Display name |
| `items[].price` | Number | Must be > 0 |
| `items[].quantity` | Number | Must be ≥ 1 |
| `createdAt` / `updatedAt` | Date | Auto-managed |

Items live inside the cart document because they're always read and written together — no need for a separate collection.

---

## API reference

**Base URL:** `http://localhost:5000`

Replace `:userId` with the `_id` you get when creating a user.  
Replace `:productId` with something like `P101`.

---

### Health check

```
GET /health
```

Tells you if the server is up and whether MongoDB is connected.

```json
{
  "success": true,
  "message": "Server is running",
  "uptime": 42,
  "database": "connected",
  "timestamp": "2026-06-20T10:00:00.000Z"
}
```

---

### Users

#### Create a user

```
POST /api/users
```

```json
{
  "name": "Dhanvi",
  "email": "dhanvi@gmail.com"
}
```

Save the `_id` from the response — you'll need it for cart routes.

#### List users (paginated)

```
GET /api/users?page=1&limit=10
```

```json
{
  "success": true,
  "count": 1,
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  },
  "data": [ ... ]
}
```

---

### Cart

#### Add an item

```
POST /api/cart/:userId/add
```

```json
{
  "productId": "P101",
  "productName": "Shoes",
  "price": 1000,
  "quantity": 2
}
```

If that product is already in the cart, quantity gets added to the existing line (no duplicates). A cart is created automatically if the user doesn't have one yet.

Cart responses also include a handy summary:

```json
{
  "success": true,
  "data": { ... },
  "summary": {
    "uniqueItems": 1,
    "totalQuantity": 2,
    "subtotal": 2000
  }
}
```

#### View cart

```
GET /api/cart/:userId
```

#### Checkout (with discounts)

```
GET /api/cart/:userId/checkout
```

```json
{
  "subtotal": 12000,
  "discount": 2400,
  "finalAmount": 9600,
  "campaignTier": "Gold"
}
```

#### Update an item

```
PATCH /api/cart/:userId/item/:productId
```

Send at least one field:

```json
{
  "quantity": 3,
  "price": 950,
  "productName": "Running Shoes"
}
```

#### Remove one item (Feature X)

```
DELETE /api/cart/:userId/item/:productId
```

#### Clear the whole cart

```
DELETE /api/cart/:userId
```

---

## Promotion tiers

Discounts are based on **cart subtotal** (sum of price × quantity for all items).

| Tier | Cart value | You save |
|------|------------|----------|
| Bronze | Under ₹5,000 | 0% |
| Silver | ₹5,000 – ₹9,999 | 10% |
| Gold | ₹10,000+ | 20% |

**Example — Gold tier:**

```
6 × Shoes @ ₹1,000 = ₹6,000
2 × Watch @ ₹3,000 = ₹6,000
─────────────────────────────
Subtotal: ₹12,000  →  Gold (20% off)
Discount: ₹2,400
You pay:  ₹9,600
```

All the math lives in `services/promotionService.js` so it's easy to change later.

---

## Feature X — why item removal?

**What:** `DELETE /api/cart/:userId/item/:productId`

**Why:** A cart you can only add to isn't useful. People change their minds, go over budget, or add the wrong thing. Removing items is basic cart functionality — more important than something like TTL or soft-delete for a first production version.

It finds the item by `productId`, removes it from the array, and returns the updated cart. Clear 404s if the user, cart, or item doesn't exist.

More detail in `DESIGN.md`.

---

## Validation errors

Bad input → **400** with a clear message:

```json
{
  "success": false,
  "message": "Validation Failed",
  "errors": [
    "price must be greater than 0",
    "quantity must be at least 1"
  ]
}
```

Bad `userId` in the URL:

```json
{
  "success": false,
  "message": "Invalid userId: not-a-valid-id"
}
```

---

## Try it end-to-end

**PowerShell:**

```powershell
# 1. Create user
$user = Invoke-RestMethod -Method POST -Uri http://localhost:5000/api/users `
  -ContentType "application/json" `
  -Body '{"name":"Dhanvi","email":"dhanvi@gmail.com"}'

$userId = $user.data._id

# 2. Add to cart
Invoke-RestMethod -Method POST -Uri "http://localhost:5000/api/cart/$userId/add" `
  -ContentType "application/json" `
  -Body '{"productId":"P101","productName":"Shoes","price":1000,"quantity":6}'

# 3. Checkout
Invoke-RestMethod "http://localhost:5000/api/cart/$userId/checkout"

# 4. Remove item
Invoke-RestMethod -Method DELETE "http://localhost:5000/api/cart/$userId/item/P101"
```

**Browser (GET only):**

| What | URL |
|------|-----|
| Health | http://localhost:5000/health |
| Users | http://localhost:5000/api/users |
| Cart | http://localhost:5000/api/cart/YOUR_USER_ID |
| Checkout | http://localhost:5000/api/cart/YOUR_USER_ID/checkout |

Use Postman for POST, PATCH, and DELETE.

---

## Assessment checklist

| Requirement | Where it lives |
|-------------|----------------|
| Multi-tenant cart isolation | `Cart.userId` + route scoping |
| Item ingestion | `POST /api/cart/:userId/add` |
| Checkout with promotions | `GET /api/cart/:userId/checkout` + `promotionService.js` |
| Feature X | `DELETE /api/cart/:userId/item/:productId` |
| Validation & security | Joi middleware, ObjectId checks, error handler, rate limiting |
| Architecture docs | `DESIGN.md` |

---

## Project structure

```
├── config/db.js              → MongoDB connection
├── controllers/              → Handle requests, call services
├── middleware/               → Validation, errors, logging, rate limits
├── models/                   → User & Cart schemas
├── routes/                   → URL → controller mapping
├── services/                 → Cart logic, promotions, user lookups
├── utils/                    → Helpers (errors, async wrapper, etc.)
├── server.js                 → Entry point
├── README.md                 → You are here
└── DESIGN.md                 → Architecture deep-dive
```

---

## License

MIT
