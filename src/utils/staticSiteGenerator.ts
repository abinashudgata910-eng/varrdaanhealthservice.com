import { ACCENT_PALETTES } from '../data/defaultStore';
import { Product, StaticFileEntry, StoreConfig } from '../types/store';
import { formatINR } from './commerce';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateProjectBriefMarkdown(
  store: StoreConfig,
  products: Product[]
): string {
  const prices = products.map((p) => p.price);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;
  const palette = ACCENT_PALETTES[store.accentTheme] || ACCENT_PALETTES.indigo;

  return `# PROJECT BRIEF — ${store.name}

## 1. Business & Target Customer
- **Store Name**: ${store.name}
- **Tagline**: ${store.tagline}
- **Products / Niche**: ${store.niche}
- **Target Customer**: ${store.targetCustomer}
- **Dispatch City / Studio**: ${store.city}

## 2. Brand Personality & Visual Direction
- **Brand Vibe**: ${store.brandVibe}
- **Primary Accent Colour**: ${palette.label} (\`${palette.hexPrimary}\`)
- **Canvas & Surfaces**: Crisp Alabaster (\`#FAFAFA\`), Pure White (\`#FFFFFF\`), Charcoal Ink (\`#18181B\`)
- **Typography**: Playfair Display (Headings) + Plus Jakarta Sans (Body)

## 3. Launch Catalogue Summary
- **Product Count**: ${products.length} products
- **Price Range**: ${formatINR(minPrice)} – ${formatINR(maxPrice)} (Indian Rupees ₹)
- **Categories**: ${Array.from(new Set(products.map((p) => p.category))).join(', ')}

${products.map((p, idx) => `${idx + 1}. **${p.name}** (${p.category}) — ${formatINR(p.price)}`).join('\n')}

## 4. Website Pages
- \`index.html\` — Home page (Hero, Featured Products, Craftsmanship & Reviews, Footer)
- \`shop.html\` — Full catalogue grid with category filter buttons
- \`product.html\` — Dynamic product detail view via \`?id=\` URL parameter
- \`cart.html\` — Shopping cart (\`localStorage\`), UPI QR/ID section & WhatsApp checkout
- \`about.html\` — Brand story, shipping policy & FAQ
- \`contact.html\` — Direct WhatsApp, phone, email & contact enquiry form

## 5. Payments, Shipping & Contact
- **Payment Options**: ${store.paymentMethods.join(', ')}
- **UPI ID**: \`${store.upiId}\`
- **WhatsApp Order Number**: \`+${store.whatsappNumber}\`
- **Email**: ${store.email}
- **Shipping Rule**: Free Pan-India shipping above ${formatINR(store.freeShippingThreshold)} (otherwise ${formatINR(store.shippingFee)})

## 6. Domain & Deployment Target
- **Planned Custom Domain**: \`${store.domain}\`
- **Tech Stack**: Plain HTML, CSS, and Vanilla JavaScript (zero build tools, static hosting ready)
- **Recommended Free Host**: Netlify connected to GitHub + GoDaddy custom DNS
`;
}

function buildHead(
  store: StoreConfig,
  pageTitle: string,
  description: string
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)} — ${escapeHtml(store.name)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)} — ${escapeHtml(store.name)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="website" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="css/style.css" />
</head>`;
}

function buildHeaderHtml(store: StoreConfig, activePage: string): string {
  const link = (href: string, label: string, key: string) =>
    `<a href="${href}" class="nav-link${activePage === key ? ' active' : ''}">${label}</a>`;

  return `  <header class="site-header">
    <div class="container header-inner">
      <a href="index.html" class="brand-mark">${escapeHtml(store.name)}</a>
      <nav class="desktop-nav" aria-label="Primary Navigation">
        ${link('index.html', 'Home', 'home')}
        ${link('shop.html', 'Shop', 'shop')}
        ${link('about.html', 'About', 'about')}
        ${link('contact.html', 'Contact', 'contact')}
      </nav>
      <div class="header-actions">
        <a href="cart.html" class="btn btn-primary cart-cta">Cart (<span data-cart-count>0</span>)</a>
        <button type="button" class="menu-toggle" aria-label="Toggle menu" aria-expanded="false" id="menuToggle">Menu</button>
      </div>
    </div>
    <nav class="mobile-nav" id="mobileNav" hidden aria-label="Mobile Navigation">
      ${link('index.html', 'Home', 'home')}
      ${link('shop.html', 'Shop', 'shop')}
      ${link('about.html', 'About', 'about')}
      ${link('contact.html', 'Contact', 'contact')}
      <a href="cart.html" class="nav-link">Cart (<span data-cart-count>0</span>)</a>
    </nav>
  </header>`;
}

function buildFooterHtml(store: StoreConfig): string {
  return `  <footer class="site-footer">
    <div class="container footer-grid">
      <div>
        <p class="footer-brand">${escapeHtml(store.name)}</p>
        <p class="muted">${escapeHtml(store.tagline)}</p>
      </div>
      <div>
        <p class="footer-heading">Store</p>
        <ul class="footer-links">
          <li><a href="shop.html">Shop All</a></li>
          <li><a href="about.html">About &amp; Shipping</a></li>
          <li><a href="contact.html">Contact Us</a></li>
          <li><a href="cart.html">View Cart</a></li>
        </ul>
      </div>
      <div>
        <p class="footer-heading">Direct Support</p>
        <p class="muted">WhatsApp: ${escapeHtml(store.phoneDisplay)}</p>
        <p class="muted">Email: ${escapeHtml(store.email)}</p>
        <p class="muted">UPI · Cash on Delivery · Pan-India Dispatch</p>
      </div>
    </div>
    <div class="container footer-bottom">
      <p>&copy; ${new Date().getFullYear()} ${escapeHtml(store.name)}. All rights reserved.</p>
    </div>
  </footer>

  <!-- Sticky WhatsApp Floating Button -->
  <a
    href="https://wa.me/${store.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(`Namaste ${store.name}, I have a question about your products.`)}"
    target="_blank"
    rel="noopener noreferrer"
    class="whatsapp-float"
    aria-label="Chat on WhatsApp"
  >
    WhatsApp
  </a>

  <script src="js/products.js"></script>
  <script src="js/main.js"></script>`;
}

export function generateStaticSiteFiles(
  store: StoreConfig,
  products: Product[]
): StaticFileEntry[] {
  const palette = ACCENT_PALETTES[store.accentTheme] || ACCENT_PALETTES.indigo;

  const indexHtml = `${buildHead(store, 'Home', store.heroSubtitle)}
<body>
${buildHeaderHtml(store, 'home')}
  <main>
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="kicker">${escapeHtml(store.city)} · Pan-India Shipping</p>
          <h1>${escapeHtml(store.heroTitle)}</h1>
          <p class="lead">${escapeHtml(store.heroSubtitle)}</p>
          <div class="hero-actions">
            <a href="shop.html" class="btn btn-primary">Explore Collection</a>
            <a href="about.html" class="btn btn-outline">Our Craft Story</a>
          </div>
        </div>
        <div class="hero-media">
          <img src="images/hero.jpg" alt="${escapeHtml(store.name)} featured collection showcase" />
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <h2>Featured Collection</h2>
            <p class="muted">Small-batch pieces priced transparently in Indian Rupees (₹).</p>
          </div>
          <a href="shop.html" class="text-link">View all products &rarr;</a>
        </div>
        <div class="product-grid" id="featuredProducts"></div>
      </div>
    </section>

    <section class="section surface-alt">
      <div class="container">
        <h2>Why Shop With ${escapeHtml(store.name)}</h2>
        <div class="pillars-grid">
          <article class="pillar">
            <h3>Direct from Makers</h3>
            <p class="muted">Crafted in small batches with fair pricing and zero middlemen.</p>
          </article>
          <article class="pillar">
            <h3>UPI, COD &amp; WhatsApp</h3>
            <p class="muted">Pay smoothly via UPI QR (${escapeHtml(store.upiId)}), Cash on Delivery, or WhatsApp confirmation.</p>
          </article>
          <article class="pillar">
            <h3>Safe Pan-India Delivery</h3>
            <p class="muted">Free shipping above ${formatINR(store.freeShippingThreshold)} with protective plastic-free packaging.</p>
          </article>
        </div>
      </div>
    </section>
  </main>
${buildFooterHtml(store)}
</body>
</html>`;

  const shopHtml = `${buildHead(store, 'Shop All Products', `Browse all products from ${store.name}. Prices in INR with UPI and WhatsApp checkout.`)}
<body>
${buildHeaderHtml(store, 'shop')}
  <main class="section">
    <div class="container">
      <div class="section-head">
        <div>
          <h1>Shop All</h1>
          <p class="muted">Filter by category and tap any piece for dimensions, care, and variants.</p>
        </div>
      </div>
      <div class="filter-bar" id="categoryFilters" role="group" aria-label="Filter products by category"></div>
      <div class="product-grid" id="shopProducts"></div>
    </div>
  </main>
${buildFooterHtml(store)}
</body>
</html>`;

  const productHtml = `${buildHead(store, 'Product Details', `Detailed product specifications, INR pricing, and WhatsApp order for ${store.name}.`)}
<body>
${buildHeaderHtml(store, 'shop')}
  <main class="section">
    <div class="container">
      <p class="breadcrumb"><a href="shop.html">&larr; Back to Shop</a></p>
      <div id="productDetail" class="pdp-grid"></div>
    </div>
  </main>
${buildFooterHtml(store)}
</body>
</html>`;

  const cartHtml = `${buildHead(store, 'Your Cart & Checkout', `Review your cart and place your order via UPI or WhatsApp with ${store.name}.`)}
<body>
${buildHeaderHtml(store, 'cart')}
  <main class="section">
    <div class="container">
      <h1>Your Cart</h1>
      <div class="cart-layout">
        <section>
          <div id="cartItems"></div>
          <div id="cartSummary" class="summary-card"></div>
        </section>

        <section class="checkout-card" aria-label="Checkout details">
          <h2>Delivery &amp; Payment</h2>
          <p class="muted">Submit your details to open a pre-filled WhatsApp order message, or pay via UPI below.</p>

          <div class="upi-box">
            <p class="upi-label">Instant UPI Payment</p>
            <p class="upi-id" id="upiIdText">${escapeHtml(store.upiId)}</p>
            <button type="button" class="btn btn-outline" id="copyUpiBtn">Copy UPI ID</button>
            <p class="muted small">Replace <code>images/upi-qr.png</code> with your own GPay / PhonePe / Paytm merchant QR image.</p>
          </div>

          <form id="checkoutForm" class="checkout-form" novalidate>
            <label>
              Full Name
              <input type="text" name="fullName" required placeholder="e.g., Meera Nair" />
            </label>
            <label>
              Mobile Number (10-digit)
              <input type="tel" name="phone" required placeholder="e.g., 9820411289" />
            </label>
            <label>
              Complete Delivery Address
              <textarea name="address" rows="3" required placeholder="House/Flat no, Street, Landmark"></textarea>
            </label>
            <label>
              City &amp; PIN Code
              <input type="text" name="pincode" required placeholder="e.g., Bengaluru - 560038" />
            </label>
            <p id="checkoutError" class="form-error" role="alert"></p>
            <button type="submit" class="btn btn-primary btn-full">Place Order via WhatsApp</button>
          </form>
        </section>
      </div>
    </div>
  </main>
${buildFooterHtml(store)}
</body>
</html>`;

  const aboutHtml = `${buildHead(store, 'About Us', `Learn the story behind ${store.name} and our Indian craft studio in ${store.city}.`)}
<body>
${buildHeaderHtml(store, 'about')}
  <main class="section">
    <div class="container prose-container">
      <p class="kicker">Our Story · ${escapeHtml(store.city)}</p>
      <h1>About ${escapeHtml(store.name)}</h1>
      <p class="lead">${escapeHtml(store.tagline)}</p>
      <p>We work directly with skilled workshops across India to create enduring everyday objects. Every order is packed carefully and dispatched within 24–48 hours.</p>
      <h2>Shipping &amp; Returns</h2>
      <p>Orders above ${formatINR(store.freeShippingThreshold)} qualify for free Pan-India delivery. Below that, a flat shipping charge of ${formatINR(store.shippingFee)} applies. Damaged items are replaced free when reported within 48 hours on WhatsApp.</p>
    </div>
  </main>
${buildFooterHtml(store)}
</body>
</html>`;

  const contactHtml = `${buildHead(store, 'Contact Us', `Contact ${store.name} via WhatsApp, phone, or email for orders and gifting enquiries.`)}
<body>
${buildHeaderHtml(store, 'contact')}
  <main class="section">
    <div class="container contact-grid">
      <div>
        <p class="kicker">Direct Support</p>
        <h1>Get in Touch</h1>
        <p class="muted">Have a sizing question or bulk gifting enquiry? Message us directly.</p>
        <ul class="contact-list">
          <li><strong>WhatsApp / Phone:</strong> ${escapeHtml(store.phoneDisplay)}</li>
          <li><strong>Email:</strong> ${escapeHtml(store.email)}</li>
          <li><strong>Studio:</strong> ${escapeHtml(store.city)}</li>
          <li><strong>UPI ID:</strong> ${escapeHtml(store.upiId)}</li>
        </ul>
      </div>
      <form id="contactForm" class="checkout-card checkout-form">
        <h2>Send an Enquiry</h2>
        <label>Your Name <input type="text" name="name" required placeholder="Your full name" /></label>
        <label>Phone or Email <input type="text" name="contact" required placeholder="98XXXXXXXX or email" /></label>
        <label>Message <textarea name="message" rows="4" required placeholder="Tell us how we can help"></textarea></label>
        <button type="submit" class="btn btn-primary btn-full">Send via WhatsApp</button>
      </form>
    </div>
  </main>
${buildFooterHtml(store)}
</body>
</html>`;

  const styleCss = `/* ==========================================================================
   ${store.name} — Mobile-First Static Storefront Stylesheet
   Edit the CSS variables below to customize colours and fonts effortlessly.
   ========================================================================== */

:root {
  --bg: #fafafa;
  --surface: #ffffff;
  --surface-alt: #f3f4f6;
  --ink: #18181b;
  --muted: #52525b;
  --border: #e4e4e7;
  --accent: ${palette.hexPrimary};
  --accent-hover: ${palette.hexHover};
  --font-serif: "Playfair Display", Georgia, serif;
  --font-sans: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
  --radius: 10px;
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  font-family: var(--font-sans);
  background: var(--bg);
  color: var(--ink);
  line-height: 1.6;
}

img { max-width: 100%; display: block; }
a { color: inherit; text-decoration: none; }
h1, h2, h3 { font-family: var(--font-serif); line-height: 1.2; margin: 0 0 0.75rem; }

.container { width: 100%; max-width: 1200px; margin: 0 auto; padding: 0 16px; }
.section { padding: 48px 0; }
.surface-alt { background: var(--surface-alt); }
.muted { color: var(--muted); }
.small { font-size: 0.85rem; }
.kicker { font-size: 0.85rem; color: var(--muted); margin-bottom: 0.75rem; }

/* Header & Mobile Navigation */
.site-header {
  position: sticky;
  top: 0;
  z-index: 40;
  background: rgba(255, 255, 255, 0.96);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(8px);
}
.header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 68px;
}
.brand-mark { font-family: var(--font-serif); font-size: 1.35rem; font-weight: 700; white-space: nowrap; }
.desktop-nav { display: none; gap: 24px; }
.nav-link { font-size: 0.95rem; font-weight: 500; color: var(--muted); padding: 8px 0; }
.nav-link:hover, .nav-link.active { color: var(--ink); }
.header-actions { display: flex; align-items: center; gap: 10px; }
.menu-toggle {
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: var(--radius);
  font-weight: 600;
  cursor: pointer;
}
.mobile-nav {
  display: flex;
  flex-direction: column;
  padding: 12px 16px 20px;
  border-top: 1px solid var(--border);
  background: var(--surface);
}
.mobile-nav[hidden] { display: none; }
.mobile-nav .nav-link { min-height: 44px; display: flex; align-items: center; }

/* Buttons (Minimum 44px tall for mobile taps) */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 20px;
  border-radius: var(--radius);
  font-weight: 600;
  font-size: 0.95rem;
  cursor: pointer;
  border: 1px solid transparent;
  transition: background 0.18s ease, transform 0.18s ease;
}
.btn-primary { background: var(--accent); color: #ffffff; }
.btn-primary:hover { background: var(--accent-hover); }
.btn-outline { background: var(--surface); color: var(--ink); border-color: var(--border); }
.btn-outline:hover { border-color: var(--ink); }
.btn-full { width: 100%; }

/* Hero */
.hero { padding: 36px 0 56px; }
.hero-grid { display: grid; gap: 32px; align-items: center; }
.hero-copy h1 { font-size: clamp(2rem, 4.2vw, 3.4rem); }
.hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; }
.hero-media img {
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  border-radius: 14px;
  background: var(--surface-alt);
}

/* Product Grid & Cards */
.section-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 28px;
}
.text-link { font-weight: 600; color: var(--accent); }
.filter-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 24px; }
.filter-btn {
  min-height: 44px;
  padding: 8px 16px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-weight: 500;
  cursor: pointer;
}
.filter-btn.active { background: var(--accent); color: #ffffff; border-color: var(--accent); }

.product-grid { display: grid; grid-template-columns: 1fr; gap: 24px; }
.product-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.product-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0, 0, 0, 0.06); }
.product-card img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; background: var(--surface-alt); }
.product-body { padding: 16px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
.product-meta { font-size: 0.8rem; color: var(--muted); }
.product-title { font-family: var(--font-serif); font-size: 1.15rem; font-weight: 600; }
.product-price { font-weight: 700; font-variant-numeric: tabular-nums; }

/* Pillars, Cart & Checkout */
.pillars-grid, .footer-grid, .pdp-grid, .cart-layout, .contact-grid {
  display: grid;
  gap: 28px;
}
.checkout-card, .summary-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 20px;
}
.checkout-form { display: grid; gap: 14px; margin-top: 16px; }
.checkout-form label { display: grid; gap: 6px; font-size: 0.9rem; font-weight: 500; }
.checkout-form input, .checkout-form textarea {
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  font: inherit;
}
.upi-box {
  background: var(--surface-alt);
  padding: 14px;
  border-radius: 10px;
  margin-top: 12px;
}
.upi-id { font-family: monospace; font-size: 1rem; font-weight: 700; margin: 6px 0 10px; }
.cart-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 14px 0;
  border-bottom: 1px solid var(--border);
}
.qty-group { display: inline-flex; align-items: center; gap: 8px; }
.qty-btn {
  width: 44px;
  height: 44px;
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: 8px;
  font-size: 1.1rem;
  cursor: pointer;
}
.form-error { color: #b91c1c; font-size: 0.9rem; margin: 0; }

/* Footer & Sticky WhatsApp */
.site-footer { background: var(--surface); border-top: 1px solid var(--border); padding: 48px 0 24px; margin-top: 48px; }
.footer-brand { font-family: var(--font-serif); font-size: 1.25rem; font-weight: 700; }
.footer-heading { font-weight: 700; margin-bottom: 8px; }
.footer-links { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; color: var(--muted); }
.footer-bottom { border-top: 1px solid var(--border); margin-top: 28px; padding-top: 18px; font-size: 0.85rem; color: var(--muted); }

.whatsapp-float {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 50;
  min-height: 44px;
  padding: 0 18px;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  background: #15803d;
  color: #ffffff;
  font-weight: 600;
  box-shadow: 0 8px 20px rgba(21, 128, 61, 0.28);
}

/* Tablet & Desktop Breakpoints */
@media (min-width: 768px) {
  .desktop-nav { display: flex; }
  .menu-toggle { display: none; }
  .product-grid { grid-template-columns: repeat(2, 1fr); }
  .hero-grid, .pdp-grid, .contact-grid { grid-template-columns: 1fr 1fr; }
  .pillars-grid, .footer-grid { grid-template-columns: repeat(3, 1fr); }
  .cart-layout { grid-template-columns: 1.2fr 1fr; align-items: start; }
}
@media (min-width: 1024px) {
  .product-grid { grid-template-columns: repeat(3, 1fr); }
}
`;

  const productsJs = `// ==========================================================================
// ${store.name} — Product Catalogue & Store Settings
// Edit this file anytime to add, remove, or re-price your products.
// ==========================================================================

window.STORE_SETTINGS = {
  name: ${JSON.stringify(store.name)},
  whatsappNumber: ${JSON.stringify(store.whatsappNumber.replace(/\D/g, ''))},
  upiId: ${JSON.stringify(store.upiId)},
  freeShippingThreshold: ${store.freeShippingThreshold},
  shippingFee: ${store.shippingFee}
};

window.PRODUCTS = ${JSON.stringify(
    products.map((p, idx) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price: p.price,
      origin: p.origin,
      shortDescription: p.shortDescription,
      description: p.description,
      dimensions: p.dimensions,
      material: p.material,
      variants: p.variants,
      featured: p.featured,
      image: `images/product-${idx + 1}.jpg`,
      imageAlt: p.imageAlt,
    })),
    null,
    2
  )};
`;

  const mainJs = `// ==========================================================================
// ${store.name} — Storefront Cart, Filters, Dynamic PDP & WhatsApp Checkout
// ==========================================================================

(function () {
  const CART_KEY = "store_cart_v1";
  const settings = window.STORE_SETTINGS || {};
  const products = window.PRODUCTS || [];

  function formatINR(amount) {
    return "₹" + Math.round(amount).toLocaleString("en-IN");
  }

  function getCart() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartBadges();
  }

  function updateCartBadges() {
    const count = getCart().reduce((sum, item) => sum + item.quantity, 0);
    document.querySelectorAll("[data-cart-count]").forEach((el) => {
      el.textContent = String(count);
    });
  }

  function addToCart(productId, variant) {
    const cart = getCart();
    const chosenVariant = variant || "Standard";
    const found = cart.find((i) => i.productId === productId && i.variant === chosenVariant);
    if (found) {
      found.quantity += 1;
    } else {
      cart.push({ productId, variant: chosenVariant, quantity: 1 });
    }
    saveCart(cart);
  }

  function renderProductCard(product) {
    return \`
      <article class="product-card">
        <a href="product.html?id=\${encodeURIComponent(product.id)}">
          <img src="\${product.image}" alt="\${product.imageAlt}" loading="lazy" />
        </a>
        <div class="product-body">
          <span class="product-meta">\${product.category} · \${product.origin}</span>
          <a href="product.html?id=\${encodeURIComponent(product.id)}" class="product-title">\${product.name}</a>
          <p class="product-price">\${formatINR(product.price)}</p>
          <button type="button" class="btn btn-primary" data-add-id="\${product.id}">Add to Cart</button>
        </div>
      </article>
    \`;
  }

  // Mobile Menu Toggle
  const menuToggle = document.getElementById("menuToggle");
  const mobileNav = document.getElementById("mobileNav");
  if (menuToggle && mobileNav) {
    menuToggle.addEventListener("click", () => {
      const open = !mobileNav.hidden;
      mobileNav.hidden = open;
      menuToggle.setAttribute("aria-expanded", String(!open));
    });
  }

  // Home Page: Featured Products
  const featuredEl = document.getElementById("featuredProducts");
  if (featuredEl) {
    const featured = products.filter((p) => p.featured).slice(0, 6);
    featuredEl.innerHTML = featured.map(renderProductCard).join("");
  }

  // Shop Page: Filters & All Products
  const shopEl = document.getElementById("shopProducts");
  const filterEl = document.getElementById("categoryFilters");
  if (shopEl && filterEl) {
    const categories = ["All", ...new Set(products.map((p) => p.category))];
    let activeCategory = "All";

    function paintShop() {
      filterEl.innerHTML = categories
        .map(
          (cat) =>
            \`<button type="button" class="filter-btn \${cat === activeCategory ? "active" : ""}" data-cat="\${cat}">\${cat}</button>\`
        )
        .join("");

      const visible =
        activeCategory === "All"
          ? products
          : products.filter((p) => p.category === activeCategory);
      shopEl.innerHTML = visible.map(renderProductCard).join("");
    }

    filterEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      activeCategory = btn.getAttribute("data-cat");
      paintShop();
    });
    paintShop();
  }

  // Product Detail Page (?id=1)
  const pdpEl = document.getElementById("productDetail");
  if (pdpEl) {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || (products[0] && products[0].id);
    const product = products.find((p) => String(p.id) === String(id)) || products[0];
    if (product) {
      document.title = product.name + " — " + (settings.name || "Store");
      pdpEl.innerHTML = \`
        <div>
          <img src="\${product.image}" alt="\${product.imageAlt}" style="border-radius:12px;width:100%;aspect-ratio:4/3;object-fit:cover;" />
        </div>
        <div>
          <p class="kicker">\${product.category} · \${product.origin}</p>
          <h1>\${product.name}</h1>
          <p class="product-price" style="font-size:1.5rem;">\${formatINR(product.price)}</p>
          <p>\${product.description}</p>
          <p class="muted"><strong>Dimensions:</strong> \${product.dimensions}</p>
          <p class="muted"><strong>Material:</strong> \${product.material}</p>
          <div style="margin-top:20px;display:flex;gap:12px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" data-add-id="\${product.id}">Add to Cart</button>
            <a href="cart.html" class="btn btn-outline">Go to Cart</a>
          </div>
        </div>
      \`;
    }
  }

  // Global Add to Cart Listener
  document.addEventListener("click", (e) => {
    const addBtn = e.target.closest("[data-add-id]");
    if (!addBtn) return;
    const id = addBtn.getAttribute("data-add-id");
    const product = products.find((p) => String(p.id) === String(id));
    if (!product) return;
    addToCart(product.id, (product.variants && product.variants[0]) || "Standard");
    addBtn.textContent = "Added to Cart";
    setTimeout(() => {
      addBtn.textContent = "Add to Cart";
    }, 1200);
  });

  // Cart Page Rendering & WhatsApp Checkout
  const cartItemsEl = document.getElementById("cartItems");
  const cartSummaryEl = document.getElementById("cartSummary");

  function renderCartPage() {
    if (!cartItemsEl || !cartSummaryEl) return;
    const cart = getCart();
    if (!cart.length) {
      cartItemsEl.innerHTML = '<p class="muted">Your cart is empty. <a href="shop.html" class="text-link">Browse products</a>.</p>';
      cartSummaryEl.innerHTML = "";
      return;
    }

    let subtotal = 0;
    cartItemsEl.innerHTML = cart
      .map((item, idx) => {
        const p = products.find((prod) => prod.id === item.productId);
        if (!p) return "";
        const line = p.price * item.quantity;
        subtotal += line;
        return \`
          <div class="cart-row">
            <div>
              <strong>\${p.name}</strong>
              <div class="muted small">\${item.variant} · \${formatINR(p.price)}</div>
            </div>
            <div class="qty-group">
              <button type="button" class="qty-btn" data-qty-idx="\${idx}" data-delta="-1" aria-label="Decrease quantity">-</button>
              <span>\${item.quantity}</span>
              <button type="button" class="qty-btn" data-qty-idx="\${idx}" data-delta="1" aria-label="Increase quantity">+</button>
            </div>
          </div>
        \`;
      })
      .join("");

    const freeAt = settings.freeShippingThreshold || 0;
    const shipping = freeAt === 0 || subtotal >= freeAt ? 0 : settings.shippingFee || 99;
    const total = subtotal + shipping;
    cartSummaryEl.innerHTML = \`
      <p>Subtotal: <strong>\${formatINR(subtotal)}</strong></p>
      <p>Shipping: <strong>\${shipping === 0 ? "FREE" : formatINR(shipping)}</strong></p>
      <p style="font-size:1.2rem;">Total: <strong>\${formatINR(total)}</strong></p>
    \`;
  }

  if (cartItemsEl) {
    cartItemsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-qty-idx]");
      if (!btn) return;
      const idx = Number(btn.getAttribute("data-qty-idx"));
      const delta = Number(btn.getAttribute("data-delta"));
      const cart = getCart();
      if (!cart[idx]) return;
      cart[idx].quantity += delta;
      if (cart[idx].quantity <= 0) cart.splice(idx, 1);
      saveCart(cart);
      renderCartPage();
    });
    renderCartPage();
  }

  const copyUpiBtn = document.getElementById("copyUpiBtn");
  if (copyUpiBtn) {
    copyUpiBtn.addEventListener("click", () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(settings.upiId || "");
        copyUpiBtn.textContent = "UPI ID Copied";
        setTimeout(() => (copyUpiBtn.textContent = "Copy UPI ID"), 1500);
      }
    });
  }

  const checkoutForm = document.getElementById("checkoutForm");
  if (checkoutForm) {
    checkoutForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const cart = getCart();
      const errEl = document.getElementById("checkoutError");
      if (!cart.length) {
        if (errEl) errEl.textContent = "Please add at least one product before placing an order.";
        return;
      }
      const fd = new FormData(checkoutForm);
      const name = String(fd.get("fullName") || "").trim();
      const phone = String(fd.get("phone") || "").trim();
      const address = String(fd.get("address") || "").trim();
      const pincode = String(fd.get("pincode") || "").trim();
      if (!name || !phone || !address || !pincode) {
        if (errEl) errEl.textContent = "Please complete all delivery fields.";
        return;
      }
      if (errEl) errEl.textContent = "";

      let subtotal = 0;
      const itemLines = cart
        .map((item, idx) => {
          const p = products.find((prod) => prod.id === item.productId);
          if (!p) return "";
          const line = p.price * item.quantity;
          subtotal += line;
          return \`\${idx + 1}. \${p.name} (\${item.variant}) × \${item.quantity} = \${formatINR(line)}\`;
        })
        .filter(Boolean);

      const shipping = subtotal >= (settings.freeShippingThreshold || 0) ? 0 : settings.shippingFee || 99;
      const msg = [
        \`Namaste \${settings.name}! New order:\`,
        ...itemLines,
        \`Total: \${formatINR(subtotal + shipping)}\`,
        \`Name: \${name}\`,
        \`Phone: \${phone}\`,
        \`Address: \${address}, \${pincode}\`,
      ].join("\\n");

      window.location.href = \`https://wa.me/\${settings.whatsappNumber}?text=\${encodeURIComponent(msg)}\`;
    });
  }

  updateCartBadges();
})();
`;

  const gitignore = `# OS & Editor files
.DS_Store
Thumbs.db
.vscode/
.idea/
*.log
`;

  const readmeMd = `# ${store.name} — Static E-Commerce Website

${store.tagline}

## Folder Structure
- \`index.html\` — Home page
- \`shop.html\` — Full catalogue with category filters
- \`product.html\` — Product details page (uses \`?id=1\`)
- \`cart.html\` — Working \`localStorage\` cart, UPI details & WhatsApp checkout
- \`about.html\` & \`contact.html\` — Brand story & direct support
- \`css/style.css\` — Mobile-first stylesheet
- \`js/products.js\` — Edit this single file to add/update products and ₹ prices
- \`js/main.js\` — Cart, filtering, and WhatsApp order logic
- \`images/\` — Place your real product photos here (\`hero.jpg\`, \`product-1.jpg\`, etc.)

## How to Preview Locally
1. Double-click \`index.html\` to open directly in Chrome or Safari, OR
2. Run \`npx serve .\` (or VS Code Live Server) in this folder.

## Deploy Free on Netlify + GoDaddy Custom Domain (\`${store.domain}\`)
1. Push this folder to a public GitHub repository.
2. Connect the repository on Netlify (Build command: leave empty, Publish directory: \`.\`).
3. Add \`${store.domain}\` under Domain Management in Netlify and update GoDaddy DNS records.
`;

  const projectBrief = generateProjectBriefMarkdown(store, products);

  return [
    {
      path: 'PROJECT_BRIEF.md',
      language: 'markdown',
      description: 'Confirmed agency discovery brief from Prompt 1',
      content: projectBrief,
    },
    {
      path: 'index.html',
      language: 'html',
      description: 'Home page with hero banner, featured products & footer',
      content: indexHtml,
    },
    {
      path: 'shop.html',
      language: 'html',
      description: 'Responsive product grid with category filters',
      content: shopHtml,
    },
    {
      path: 'product.html',
      language: 'html',
      description: 'Dynamic product detail page via ?id= parameter',
      content: productHtml,
    },
    {
      path: 'cart.html',
      language: 'html',
      description: 'Cart, UPI payment section & WhatsApp order form',
      content: cartHtml,
    },
    {
      path: 'about.html',
      language: 'html',
      description: 'Brand story, craft clusters & shipping policy',
      content: aboutHtml,
    },
    {
      path: 'contact.html',
      language: 'html',
      description: 'Direct WhatsApp, phone, email & enquiry form',
      content: contactHtml,
    },
    {
      path: 'css/style.css',
      language: 'css',
      description: 'Mobile-first stylesheet with 44px touch targets & theme tokens',
      content: styleCss,
    },
    {
      path: 'js/products.js',
      language: 'javascript',
      description: 'Single editable array for all products & store settings',
      content: productsJs,
    },
    {
      path: 'js/main.js',
      language: 'javascript',
      description: 'localStorage cart, filters, dynamic PDP & WhatsApp checkout',
      content: mainJs,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Beginner-friendly setup and deployment documentation',
      content: readmeMd,
    },
    {
      path: '.gitignore',
      language: 'text',
      description: 'Static website git ignore rules',
      content: gitignore,
    },
  ];
}

// Pure zero-dependency ZIP archive generator (Store method 0) so users can download all static files in one click
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createStaticSiteZipBytes(files: StaticFileEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + endRecord.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, endRecord]) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}
