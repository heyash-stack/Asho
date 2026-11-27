# Asho (अशो) — Hyperlocal Town & Village Multi-Category Delivery App

A fast, mobile-first hyperlocal delivery web application built for local towns and surrounding villages in India. Designed like a native mobile app (inspired by Blinkit/Zepto simplicity) with **Village-Wise Store Routing**, **Photo Order (Parchi / Prescription)**, **WhatsApp Dispatch**, **2-Step Verification**, and full **English / हिंदी** support.

---

## Service Areas (13 Villages)

Orders are automatically routed to the nearest verified local partner store for each area:

1. **Awala Kot** *(Default)*
2. **Bajuniya Haldu**
3. **Chandpur**
4. **Dohniya**
5. **Ginatigaon**
6. **Nathujala**
7. **Nauda**
8. **Naya Pandey Gaon**
9. **Pandey Gaon**
10. **Patliya**
11. **Sonjala**
12. **Syat**
13. **Taliya**

---

## Core Features

- **Village-Wise Store Routing:** Searchable & scrollable 13-area selector that maps each village to its nearest local Kirana, Medical, Food, and Garment stores with transparent distance and ETA.
- **4 Multi-Category Storefronts:**
  - **Groceries & Daily Needs (Kirana)**
  - **Medicines & Healthcare** *(Urgent delivery + Rx upload shortcut)*
  - **Food & Restaurants** *(Local eateries & sweets)*
  - **Clothes & Fashion** *(Local garment shops)*
- **Order via Photo (Parchi / Prescription):** Capture or upload a handwritten Kirana list or doctor's prescription (includes a 1-tap demo sample photo) routed directly to the nearest mapped store.
- **Simple Checkout + WhatsApp Dispatch:** Supports **Cash on Delivery (default)** & **UPI**, groups cart items by mapped local store, and generates a formatted **WhatsApp Order Summary** (`wa.me` + Copy) for instant dispatch.
- **Live Order Status Tracker:** Interactive 4-stage tracker (`Order Placed → Packed at Local Store → Out for Delivery → Delivered`) with assigned rider details and a demo stage-advance control.
- **2-Step Verification (Security):** 6-digit mobile OTP verification (with 30s resend timer, attempt limit, and local Demo SMS auto-fill) plus an optional **4-Digit Security PIN** protecting orders, photo orders, and partner signups.
- **Partner Onboarding:** Built-in **Register Your Shop** and **Join as Delivery Boy** (Bike / Scooter / Cycle / E-Rickshaw availability) forms.
- **Bilingual Toggle (`EN | हिं`):** Instant switching between English and Hindi across the entire UI.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6
- **Styling:** Tailwind CSS v4
- **Icons:** Lucide React
- **Persistence:** Browser `localStorage` (selected area, cart, orders, security settings, and partner applications)

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (accessible on localhost & same Wi-Fi)
npm run dev -- --host

# 3. Type-check and build for production
npm run build
```

---

## Supabase Setup (Live Database)

1. Create a free project at [supabase.com](https://supabase.com).
2. In **Supabase Dashboard → SQL Editor**, run:
   - [supabase/schema.sql](supabase/schema.sql) — creates `stores`, `locations`, `products`, `orders`, and `order_items` tables with Row Level Security (RLS) policies.
   - [supabase/seed.sql](supabase/seed.sql) — seeds all 13 service areas, mapped local partner stores, and the product catalog.
3. Copy `.env.example` to `.env.local` and set your project credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
4. Restart `npm run dev` — the app will fetch products and locations live from Supabase and save checkout orders to `orders` and `order_items` (and falls back gracefully to local data if env vars are unset).

---

## Updating Real Store Names, WhatsApp Numbers & Default Area

All 13 service areas, mapped stores, delivery fees, riders, and WhatsApp numbers are stored in a single centralized file:

```text
src/data/locations.ts
```

- Change `DEFAULT_LOCATION_ID` at the top of `src/data/locations.ts` to update the default location (currently `'awala-kot'`).
- Replace the placeholder `phone` and `whatsapp` numbers (`919000000101`, etc.) and store names inside `STORES` with your real local partner details.

---

## Project Structure

```text
src/
├── components/
│   ├── BottomNav.tsx                # Mobile 5-tab app navigation bar
│   ├── FloatingCartBar.tsx          # Sticky floating cart summary bar
│   ├── OrderTrackerModal.tsx        # 4-stage live order status tracker
│   ├── ProductCard.tsx              # Product tile with ₹ pricing & quantity stepper
│   ├── TopBar.tsx                   # Location pill, 2FA shield, EN/हिं toggle & search
│   ├── TwoStepVerificationModal.tsx # 6-digit OTP + optional 4-digit PIN modal
│   └── VillageSelectorModal.tsx     # Searchable 13-area selector & store preview
├── context/
│   └── AppContext.tsx               # App state, cart, orders, routing & 2FA context
├── data/
│   ├── catalog.ts                   # Categories & Indian product catalog
│   ├── locations.ts                 # Centralized 13 service areas & partner stores
│   └── translations.ts              # Bilingual English + Hindi UI strings
├── screens/
│   ├── AccountScreen.tsx            # Security settings, order history & partner forms
│   ├── CartCheckoutScreen.tsx       # Store-grouped cart, checkout & WhatsApp preview
│   ├── CategoriesScreen.tsx         # Filterable category & mapped store view
│   ├── HomeScreen.tsx               # Home screen, photo banner, categories & bestsellers
│   └── PhotoOrderScreen.tsx         # Kirana parchi & urgent Rx upload flow
└── utils/
    └── whatsapp.ts                  # Formatted WhatsApp order summary generator
```
