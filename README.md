# Miss Behavior — DJ website

Static site (HTML/CSS/JS, no build step) hosted free on **GitHub Pages**, with an optional
**Stripe** store powered by a free **Cloudflare Worker**.

```
index.html        home — glass-shatter intro
music.html        mixes, sound, dates
store.html        merch + shopping bag (products hidden until launch)
contact.html      booking form (opens email)
success.html      thank-you page after Stripe checkout
js/config.js      ← paste the checkout worker URL here
stripe-worker/    Cloudflare Worker that creates Stripe Checkout sessions
```

---

## 1. Custom domain (Namecheap → GitHub Pages)

1. In the repo on GitHub: **Settings → Pages → Custom domain** → enter `www.missbhavior.com` → Save.
   (This creates a `CNAME` file in the repo.)
2. In Namecheap: **Domain List → Manage → Advanced DNS**. Delete the default parking records
   (`CNAME www → parkingpage.namecheap.com` and the URL Redirect record), then add:

   | Type  | Host | Value                    |
   |-------|------|--------------------------|
   | A     | @    | 185.199.108.153          |
   | A     | @    | 185.199.109.153          |
   | A     | @    | 185.199.110.153          |
   | A     | @    | 185.199.111.153          |
   | CNAME | www  | fearlessjay.github.io.   |

3. Wait for DNS (usually 10–60 min, up to 24 h). Back in **Settings → Pages**, once the DNS check
   passes, tick **Enforce HTTPS**. `missbhavior.com` will redirect to `www.missbhavior.com`.

> Optional but recommended: verify the domain under your GitHub profile
> **Settings → Pages → Add a domain** to stop anyone else claiming it.

---

## 2. Stripe store

### a. Stripe account & products
1. Create an account at <https://dashboard.stripe.com/register> and complete business activation
   (bank account, identity) to take real payments. Until then use **Test mode**.
2. **Product catalog → Add product** for each item (name, image, one-time price):
   Glitch Logo Tee, Heartbreaker Hoodie, Bolt Snapback, Misbehave Tank, Sticker Pack, Pattern Poster.
3. Copy each product's **Price ID** (`price_...`).
4. Optional: **Product catalog → Shipping rates** → create one (e.g. "Standard \$6") and copy its `shr_...` ID.
5. **Developers → API keys** → copy the **Secret key** (`sk_test_...` for testing, `sk_live_...` for real).
   Never put this key in the website code.

### b. Deploy the checkout worker (free)
Needs [Node.js](https://nodejs.org) and a free [Cloudflare account](https://dash.cloudflare.com/sign-up).

1. Edit `stripe-worker/wrangler.toml`: set `SITE_URL`, `ALLOWED_ORIGINS`, `PRICE_MAP`
   (your `price_...` IDs) and optionally `SHIPPING_RATE`.
2. Run:
   ```bash
   cd stripe-worker
   npx wrangler login
   npx wrangler secret put STRIPE_SECRET_KEY   # paste sk_test_... when asked
   npx wrangler deploy
   ```
3. Wrangler prints a URL like `https://miss-behavior-checkout.<you>.workers.dev`.
   Put it in `js/config.js`:
   ```js
   checkoutUrl: 'https://miss-behavior-checkout.<you>.workers.dev/checkout',
   ```

### c. Launch the store
In `store.html`:
- delete `hidden` from the products `<section>`, the `.cart-scrim` and the `.cart-drawer`
- remove the `<div class="coming-soon">…</div>` tag
- add the bag link back to the nav list:
  `<li><a class="nav-cart" href="#" data-cart-open>Bag<span class="count" hidden>0</span></a></li>`
- keep each product's `data-id` matching a key in `PRICE_MAP`; the `data-price` is display-only

Test with card `4242 4242 4242 4242`, any future date, any CVC. When it works, run
`npx wrangler secret put STRIPE_SECRET_KEY` again with your `sk_live_...` key and swap
`PRICE_MAP` to your live-mode price IDs, then `npx wrangler deploy`.

Orders (with sizes in the description / metadata) appear under **Payments** in Stripe,
with the customer's shipping address. Turn on email receipts in **Settings → Emails**.

---

## 3. Updating the site
Edit files, then:
```bash
git add -A
git commit -m "Update site"
git push
```
GitHub Pages redeploys in about a minute.

## Local preview
```bash
python -m http.server 5500
```
Then open <http://localhost:5500>.
