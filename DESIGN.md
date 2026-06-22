# Design Document — Adaptive E-Commerce Cart Engine

## 1. Architecture Decisions

### MVC Pattern

The project follows a strict **Model-View-Controller** architecture adapted for a REST API backend (no view layer):

| Layer | Responsibility |
|---|---|
| **Models** (`models/`) | Mongoose schemas, data shape, and database constraints |
| **Controllers** (`controllers/`) | Business logic, request/response orchestration |
| **Routes** (`routes/`) | HTTP endpoint definitions and middleware chaining |
| **Services** (`services/`) | Domain-specific logic decoupled from HTTP (promotions) |
| **Middleware** (`middleware/`) | Cross-cutting concerns (validation, error handling) |
| **Utils** (`utils/`) | Reusable helpers (async wrapper) |
| **Config** (`config/`) | Infrastructure setup (database connection) |

**Why MVC?**
- Clear separation of concerns makes each file testable in isolation
- New endpoints can be added by creating a route + controller without touching models
- Promotion logic in a service layer can be swapped or extended without modifying controllers

### Express.js as HTTP Framework

Express was chosen for its minimal footprint, mature ecosystem, and first-class middleware support. The middleware pipeline handles validation → controller → error handling in a predictable order.

### MongoDB with Mongoose

MongoDB's document model maps naturally to a cart structure (user document + embedded items array). Mongoose provides schema validation, middleware hooks, and type casting at the ODM level as a second line of defense after Joi.

---

## 2. User-Cart Relationship

```
┌──────────┐         1:1          ┌──────────┐
│   User   │ ─────────────────── │   Cart   │
│          │                      │          │
│ _id      │                      │ userId   │
│ name     │                      │ items[]  │
│ email    │                      │          │
└──────────┘                      └──────────┘
```

- Each **User** has exactly **one Cart** (enforced by `unique: true` on `Cart.userId`)
- The relationship is modeled as a **reference** (`ObjectId` ref to User), not embedding the cart inside the user document
- Carts are created **lazily** on the first `add` or `get` operation, avoiding empty cart documents for users who never shop

**Why reference over embedding?**
- Carts can grow large (many items); keeping them separate prevents bloating user documents
- Cart operations (add, remove, checkout) only touch the cart collection
- Independent indexing on `userId` enables fast cart lookups

---

## 3. Multi-Tenant Session & Schema Isolation

The assessment handout frames this as **session isolation** — the ability to serve many users concurrently without cart data leaking across tenants.

### Session / Tenant Identification

| Mechanism | Detail |
|---|---|
| Tenant key | MongoDB `User._id` passed as `:userId` route parameter |
| Isolation enforcement | Every cart query uses `{ userId }` filter — no global cart reads |
| Integrity constraint | `unique: true` on `Cart.userId` prevents duplicate carts per user |
| Input guard | `validateObjectId` middleware blocks invalid IDs before DB access |

### Why `_id` as session surrogate (not cookies/JWT)

For this assessment scope, explicit `userId` in the URL makes the API testable without auth infrastructure while still demonstrating correct multi-tenant data scoping. The pattern maps directly to production: replace the path param with `req.user.id` from a JWT middleware.

Multi-tenancy is achieved through **user-level data isolation**:

1. Every cart document stores a `userId` foreign key
2. All cart API routes require `:userId` in the URL path
3. Controllers always query `Cart.findOne({ userId })` — never return carts belonging to other users
4. The `unique` constraint on `userId` prevents duplicate carts per user at the database level

This is a **shared database, shared schema** multi-tenancy model — appropriate for an internship-scale project. In production, this would be extended with:
- Authentication middleware (JWT) to ensure users can only access their own cart
- Row-level security or tenant ID partitioning for enterprise multi-tenancy

---

## 4. Schema Design Choices

### User Schema

```javascript
{
  name: String,    // required, trimmed, max 100 chars
  email: String,   // required, unique, lowercase, validated format
  timestamps: true // createdAt, updatedAt auto-managed
}
```

- `email` is unique to prevent duplicate accounts
- `lowercase: true` ensures case-insensitive email matching

### Cart Schema

```javascript
{
  userId: ObjectId (ref: User, unique),
  items: [{
    productId: String,
    productName: String,
    price: Number (min: 0.01),
    quantity: Number (min: 1)
  }],
  timestamps: true
}
```

**Design decisions:**

| Decision | Rationale |
|---|---|
| Embedded items (not separate collection) | Items are always accessed with their parent cart; no independent item queries needed |
| `productId` as String (not ObjectId) | Products may come from an external catalog; string IDs are more flexible |
| `_id: false` on item sub-schema | Prevents unnecessary MongoDB `_id` on each embedded item |
| `unique` on `userId` | Database-level guarantee of one cart per user |
| `timestamps: true` | Tracks cart creation and last modification for auditing |

---

## 5. Validation Strategy

Validation operates at **two layers**:

### Layer 1: Joi (Request Middleware)

Applied before the controller executes. Validates:
- `productId` — required non-empty string
- `productName` — required non-empty string
- `price` — required, must be > 0
- `quantity` — required, integer, minimum 1

Returns structured 400 response:
```json
{
  "success": false,
  "message": "Validation Failed",
  "errors": ["price must be greater than 0"]
}
```

### Layer 2: Mongoose (Schema Level)

Schema-level validators act as a safety net for data integrity:
- `price: min: 0.01`
- `quantity: min: 1`
- `email: match` regex pattern

### Layer 3: Route Param Validation

`validateObjectId` middleware checks that `:userId` is a valid 24-character hex MongoDB ObjectId before any database query, preventing CastError exceptions and providing clear error messages.

---

## 6. Promotion Engine Logic

The handout permits tiering by **cart value or cart diversity**. This implementation tiers on **cart value (subtotal)**.

### Assumption: Cart Value over Diversity

| Approach | Pros | Cons | Decision |
|---|---|---|---|
| Cart value (subtotal) | Industry-standard for loyalty tiers; simple formula; easy to explain | Ignores breadth of product mix | **Selected** |
| Cart diversity (unique SKUs) | Rewards exploratory shopping | Harder to communicate to users; can conflict with bulk-buy discounts | Deferred |

Diversity-based bonuses could be added in `promotionService.js` as a secondary modifier (e.g., +2% for 5+ unique products) without changing the checkout API contract.

The promotion engine lives in `services/promotionService.js`, completely decoupled from HTTP concerns.

### Tier Determination

```
subtotal < 5000        → Bronze (0%)
5000 ≤ subtotal < 10000 → Silver (10%)
subtotal ≥ 10000        → Gold (20%)
```

### Calculation Flow

```
items[] → calculateSubtotal() → determineCampaignTier() → getDiscountRate() → applyPromotion()
```

1. **Subtotal**: Sum of `price × quantity` across all items
2. **Tier**: Determined by comparing subtotal against tier thresholds
3. **Discount**: `Math.round(subtotal × discountRate)` — rounded to avoid floating-point display issues
4. **Final Amount**: `subtotal - discount`

### Why a separate service?

- Promotion rules change frequently in e-commerce (seasonal sales, coupon codes)
- Isolating logic enables unit testing without HTTP mocks
- New tiers or rules can be added by modifying only `CAMPAIGN_TIERS` config
- Controller remains thin — it calls `applyPromotion(items)` and returns the result

---

## 7. Edge Cases Considered

| Scenario | Handling |
|---|---|
| User does not exist | 404 with `"User not found"` |
| Cart does not exist on GET | Auto-creates empty cart (lazy initialization) |
| Cart does not exist on checkout | Returns zeroed summary with Bronze tier |
| Cart does not exist on DELETE | 404 with `"Cart not found"` |
| Duplicate product in cart | Merges quantity instead of creating duplicate entry |
| Item not found during removal | 404 with product ID in message |
| Invalid MongoDB ObjectId in URL | 400 before database query |
| Empty cart checkout | Returns `{ subtotal: 0, discount: 0, finalAmount: 0, campaignTier: "Bronze" }` |
| Duplicate email on user creation | 400 with `"email already exists"` (MongoDB unique index) |
| Invalid request body | 400 with Joi validation error array |
| Unhandled server error | 500 with message via centralized error handler |
| Adding item updates price/name | If same productId exists, price and name are refreshed along with quantity increment |

---

## 8. Feature X Justification

Per the handout, Feature X must document **what was added** and **why**.

### What: Item Removal Endpoint

```
DELETE /api/cart/:userId/item/:productId
```

**Implementation:**
- Route: `routes/cartRoutes.js` — wires `validateObjectId` + `removeItemFromCart`
- Controller: `controllers/cartController.js` — finds cart by `userId`, locates item by `productId`, splices from array, saves
- Response: updated cart document with refreshed `updatedAt`

### Why: Backend Engineering Justification

A production shopping cart is incomplete without item removal. Users routinely:
- Change their mind about a product
- Find a better alternative
- Exceed budget and need to remove expensive items
- Accidentally add wrong quantities

**Design choices for Feature X:**

1. **Delete by `productId` (string)** rather than array index — indices shift when items are removed; product IDs are stable identifiers
2. **Returns updated cart** in the response so the client can immediately re-render without a separate GET
3. **Updates `updatedAt`** to maintain accurate cart modification timestamps
4. **404 for missing item** rather than silent success — explicit feedback prevents client-side confusion

**Alternative considered:** Soft delete (marking items as `removed: true`). Rejected because:
- Adds complexity to every read/checkout query (must filter removed items)
- Cart item count stays small; hard delete is simpler and sufficient

---

## 9. Trade-offs

| Decision | Benefit | Cost |
|---|---|---|
| Lazy cart creation | No empty cart documents cluttering the database | First GET returns an empty cart object even if user never shopped |
| Embedded items vs. separate collection | Simpler queries, atomic cart updates | Cannot query items across carts; large carts increase document size |
| String `productId` vs. ObjectId ref | Flexible integration with external product catalogs | No referential integrity with a Product collection |
| No authentication | Simpler API for assessment/demo purposes | Any client can access any user's cart by knowing the userId |
| Promotion logic in service file | Easy to test and modify independently | Adds an extra file/layer for a simple calculation |
| `Math.round` on discount | Clean integer amounts in API responses | Slight precision loss on fractional discounts (not an issue at current tier rates) |
| Joi + Mongoose dual validation | Defense in depth | Some validation rules are duplicated across layers |
| No pagination on GET /api/users | Simpler implementation | Will not scale for large user bases |

### Future Enhancements

- JWT authentication middleware to scope cart access to authenticated users
- Product catalog collection with ObjectId references
- Coupon code support layered on top of tier discounts
- Cart expiration (TTL index on `updatedAt`)
- Rate limiting on cart modification endpoints
- Pagination and filtering on user listing
- Webhook/event emission on checkout for order processing integration

---

## 10. Evaluation Criteria Alignment

How this codebase maps to the assessment rubric:

| Criterion | Evidence in Codebase |
|---|---|
| **Architecture** | MVC layout: `routes/` → `controllers/` → `models/`; promotion logic in `services/`; cross-cutting concerns in `middleware/` and `utils/` |
| **Data Integrity** | Mongoose schema constraints (`unique`, `min`, `required`); Joi pre-persistence validation; embedded item sub-schema with `_id: false` |
| **Handling Ambiguity** | Documented assumptions: cart-value tiers, lazy cart creation, string `productId`, `_id` as tenant key; tier math with explicit formulas |
| **Engineering Rationale (Feature X)** | Item removal chosen over TTL/rate-limiting as the highest-impact baseline cart operation; alternatives documented in §8 |
