 <!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MM MARKET — Pi Mainnet Escrow</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://sdk.minepi.com/pi-sdk.js"></script>
  <style>
    :root { color-scheme: dark; }
    body {
      background: radial-gradient(circle at top right, #064e3b 0%, #0f172a 42%, #020617 90%);
      color: #f8fafc;
      font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .panel { background: rgba(15, 23, 42, 0.9); backdrop-filter: blur(14px); border: 1px solid rgba(148, 163, 184, 0.2); }
    .card { background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(148, 163, 184, 0.16); transition: transform 0.18s ease, border-color 0.18s ease; }
    .card:hover { transform: translateY(-2px); border-color: rgba(52, 211, 153, 0.55); }
  </style>
</head>
<body class="min-h-screen flex flex-col">

  <!-- Header (No Sign In button in front) -->
  <header class="sticky top-0 z-40 panel border-b border-slate-800">
    <div class="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-amber-300 text-slate-950 font-black flex items-center justify-center text-sm">MM</div>
        <div>
          <div class="flex items-center gap-2">
            <h1 class="font-extrabold text-base leading-none">MM MARKET</h1>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">GLOBAL MAINNET</span>
          </div>
          <p class="text-[11px] text-slate-400 mt-0.5">@omer25091 • 7-Decimal Pi Escrow</p>
        </div>
      </div>

      <div class="flex items-center gap-2 flex-wrap text-xs">
        <span id="sessionBadge" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300">Mainnet</span>
        <button type="button" onclick="openModal('deliveryModal')" class="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold">Delivery Zones</button>
        <button type="button" onclick="openSellerModal(null)" class="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold">+ Seller Studio</button>
        <button type="button" onclick="openOrdersModal()" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700">Orders (<span id="ordersCount">0</span>)</button>
        <button type="button" onclick="openCartModal()" class="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-extrabold">Cart (<span id="cartCount">0</span>)</button>
      </div>
    </div>
  </header>

  <!-- Rate Strip -->
  <div class="bg-slate-950/85 border-b border-slate-800">
    <div class="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2.5 flex-wrap">
        <span class="text-emerald-300 font-semibold">● Escrow Active (0.0000001 π)</span>
        <span id="liveRateBadge" class="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono font-bold">1 π = $314,159.0000 USD</span>
        <span id="regionBadge" class="px-2 py-0.5 rounded bg-slate-800 text-amber-300">Region: Zambia</span>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <select id="rateMode" onchange="handleRateMode()" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-0.5 text-[11px] text-amber-300">
          <option value="gcv" selected>GCV Consensus ($314,159)</option>
          <option value="custom">Custom Rate Override</option>
        </select>
        <input id="customRateInput" type="number" step="0.0000001" min="0.0000001" placeholder="USD / 1 π" onchange="applyCustomRate()" class="hidden w-28 bg-slate-900 border border-amber-400/50 rounded-lg px-2 py-0.5 text-[11px]" />
        <button type="button" onclick="resetConsensus()" class="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[11px]">↻ $314,159</button>
      </div>
    </div>
  </div>

  <!-- Main -->
  <main class="flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6">

    <!-- Welcome Banner (English) -->
    <section id="welcomeBanner" class="panel rounded-2xl p-4 sm:p-5 border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div class="space-y-1">
        <p class="text-[11px] uppercase tracking-wider text-emerald-300 font-bold">MM MARKET (@omer25091)</p>
        <h2 class="text-base sm:text-lg font-extrabold">Welcome to MM MARKET — Global Pi Mainnet Escrow</h2>
        <p class="text-xs text-slate-300">Listings stay saved in your browser, automatically sync to the active π rate, and can be edited or deleted by the seller.</p>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <button type="button" onclick="openSellerModal(null)" class="px-3.5 py-2 rounded-xl bg-emerald-400 text-slate-950 font-bold text-xs">Add Product</button>
        <button type="button" onclick="dismissWelcome()" class="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs">Dismiss</button>
      </div>
    </section>

    <!-- Search & Filters -->
    <section class="panel rounded-2xl p-4 space-y-3">
      <div class="grid grid-cols-1 md:grid-cols-4 gap-3">
        <input id="searchInput" oninput="renderProducts()" type="search" placeholder="Search products, sellers, categories, cities..." class="md:col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-400" />
        <select id="categorySelect" onchange="syncCategory()" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm"></select>
        <select id="sortSelect" onchange="renderProducts()" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm">
          <option value="featured">Sort: Featured</option>
          <option value="asc">Price: Low to High (7-dec π)</option>
          <option value="desc">Price: High to Low (7-dec π)</option>
          <option value="newest">Newest Arrivals</option>
        </select>
      </div>
      <div id="categoryPills" class="flex gap-2 overflow-x-auto pb-1"></div>
    </section>

    <!-- Listings -->
    <section>
      <div class="flex items-center justify-between mb-3">
        <h2 class="text-lg font-extrabold">Marketplace Listings</h2>
        <span id="countBadge" class="text-xs text-slate-400"></span>
      </div>
      <div id="productsGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"></div>
    </section>
  </main>

  <!-- Footer (Sign In moved to bottom alongside Legal) -->
  <footer class="panel border-t border-slate-800 mt-10">
    <div class="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
      <span>MM MARKET • Operator: <strong class="text-emerald-300">@omer25091</strong></span>
      <div class="flex items-center gap-4 flex-wrap">
        <button type="button" onclick="openModal('authModal')" class="hover:text-emerald-300">Country / Sign In</button>
        <button type="button" onclick="openLegal('privacy')" class="hover:text-emerald-300">Privacy Policy</button>
        <button type="button" onclick="openLegal('terms')" class="hover:text-emerald-300">Terms of Service</button>
      </div>
    </div>
  </footer>

  <!-- Auth Modal -->
  <div id="authModal" class="fixed inset-0 z-50 hidden bg-slate-950/85 flex items-center justify-center p-4">
    <div class="panel rounded-2xl max-w-md w-full p-5 space-y-4">
      <div class="flex justify-between items-center">
        <h3 class="font-extrabold text-base">Country & Pi Sign In</h3>
        <button type="button" onclick="closeModal('authModal')" class="text-slate-400">✕</button>
      </div>
      <select id="countrySelect" onchange="saveCountry()" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm"></select>
      <button type="button" onclick="signInPi(false)" class="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 font-extrabold text-sm">Authenticate Pi Wallet (username + payments)</button>
      <div class="flex gap-2">
        <input id="emailInput" type="email" placeholder="you@example.com" class="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
        <button type="button" onclick="signInEmail()" class="px-4 py-2 rounded-xl bg-slate-800 text-sm font-semibold">Email</button>
      </div>
      <p id="authStatus" class="text-xs text-slate-400"></p>
    </div>
  </div>

  <!-- Cart & Escrow Modal -->
  <div id="cartModal" class="fixed inset-0 z-50 hidden bg-slate-950/85 flex items-center justify-center p-4">
    <div class="panel rounded-2xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
      <div class="flex justify-between items-center">
        <h3 class="font-extrabold text-base">Escrow Cart & Buyer Profile</h3>
        <button type="button" onclick="closeModal('cartModal')" class="text-slate-400">✕</button>
      </div>
      <div id="cartItems" class="space-y-2 text-sm"></div>
      <div class="border-t border-slate-800 pt-3 space-y-2">
        <div class="flex justify-between items-center">
          <span class="text-xs font-bold text-amber-300">Required Buyer Profile</span>
          <span id="piScopeBadge" class="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">Checking...</span>
        </div>
        <input id="buyerName" type="text" placeholder="Full Legal Name" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
        <input id="buyerPhone" type="tel" placeholder="Phone / WhatsApp" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
        <input id="buyerAddress" type="text" placeholder="Delivery Address, City & Country" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
      </div>
      <div class="flex justify-between font-extrabold text-sm border-t border-slate-800 pt-2">
        <span>Total (7 Decimals)</span>
        <span id="cartTotal" class="text-emerald-300 font-mono">0.0000000 π</span>
      </div>
      <div id="piWarnBox" class="hidden rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 space-y-2">
        <p class="text-xs text-amber-200">Authenticate Pi Wallet inside <strong>Pi Browser</strong>. If payment fails, confirm <strong>worker.js</strong> is deployed and <strong>PI_API_KEY</strong> is set in Cloudflare Production.</p>
        <button type="button" onclick="signInPi(true)" class="w-full py-2 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs">Authenticate Pi Wallet Now</button>
      </div>
      <p id="payStatus" class="text-xs text-slate-300 break-words"></p>
      <button id="payBtn" type="button" onclick="payWithPi()" class="w-full py-3 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-sm">Confirm Profile & Pay with Pi</button>
    </div>
  </div>

  <!-- Seller Studio Modal (Create & Edit) -->
  <div id="sellerModal" class="fixed inset-0 z-50 hidden bg-slate-950/85 flex items-center justify-center p-4">
    <div class="panel rounded-2xl max-w-lg w-full p-5 space-y-3 max-h-[90vh] overflow-y-auto">
      <div class="flex justify-between items-center">
        <h3 id="sellerModalTitle" class="font-extrabold text-base">Seller Studio</h3>
        <button type="button" onclick="closeModal('sellerModal')" class="text-slate-400">✕</button>
      </div>
      <input id="sTitle" type="text" placeholder="Product Title" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
      <div class="grid grid-cols-2 gap-2">
        <select id="sMode" onchange="toggleSellerMode()" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-amber-300">
          <option value="usd_live" selected>Sync to π Rate (USD)</option>
          <option value="fixed_pi">Fixed Pi (7 Decimals)</option>
        </select>
        <select id="sCat" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"></select>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <input id="sUsd" oninput="updateSellerPreview()" type="number" step="0.01" min="0.01" placeholder="USD Price" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
        <input id="sPi" oninput="updateSellerPreview()" type="number" step="0.0000001" min="0.0000001" placeholder="Pi (0.0000000)" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-mono" />
      </div>
      <p id="sPreviewText" class="text-[11px] text-emerald-300"></p>
      <input id="sLoc" type="text" placeholder="Origin City / Country (e.g. Solwezi, Zambia)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
      <textarea id="sDesc" rows="2" placeholder="Description..." class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"></textarea>
      <div class="grid grid-cols-2 gap-2">
        <button type="button" onclick="document.getElementById('camInput').click()" class="py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-xs">📷 Take Photo (Camera)</button>
        <button type="button" onclick="document.getElementById('galInput').click()" class="py-2.5 rounded-xl bg-sky-500/20 border border-sky-500/40 text-sky-300 font-bold text-xs">🖼️ Choose from Gallery</button>
      </div>
      <input id="camInput" type="file" accept="image/*" capture="environment" onchange="onImgSelect(event)" class="hidden" />
      <input id="galInput" type="file" accept="image/*" onchange="onImgSelect(event)" class="hidden" />
      <div id="imgPreviewWrap" class="hidden relative rounded-xl overflow-hidden border border-slate-700">
        <img id="imgPreview" src="" alt="Preview" class="w-full h-40 object-cover" />
        <button type="button" onclick="clearImg()" class="absolute top-2 right-2 px-2 py-1 rounded bg-slate-950/85 text-rose-300 text-xs">Remove</button>
      </div>
      <button id="saveListingBtn" type="button" onclick="saveListing()" class="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 font-extrabold text-sm">Publish Listing</button>
    </div>
  </div>

  <!-- Orders Modal -->
  <div id="ordersModal" class="fixed inset-0 z-50 hidden bg-slate-950/85 flex items-center justify-center p-4">
    <div class="panel rounded-2xl max-w-lg w-full p-5 space-y-3 max-h-[85vh] overflow-y-auto">
      <div class="flex justify-between items-center">
        <h3 class="font-extrabold text-base">Mainnet Orders & Receipts</h3>
        <button type="button" onclick="closeModal('ordersModal')" class="text-slate-400">✕</button>
      </div>
      <div id="ordersList" class="space-y-2 text-xs"></div>
    </div>
  </div>

  <!-- Delivery Modal -->
  <div id="deliveryModal" class="fixed inset-0 z-50 hidden bg-slate-950/85 flex items-center justify-center p-4">
    <div class="panel rounded-2xl max-w-2xl w-full p-5 space-y-3">
      <div class="flex justify-between items-center">
        <h3 class="font-extrabold text-base">Delivery Zones (Google Maps)</h3>
        <button type="button" onclick="closeModal('deliveryModal')" class="text-slate-400">✕</button>
      </div>
      <div class="flex gap-2">
        <input id="mapInput" type="text" value="Solwezi, Zambia" class="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
        <button type="button" onclick="updateMap()" class="px-4 py-2 rounded-xl bg-sky-400 text-slate-950 font-bold text-xs">Locate</button>
      </div>
      <div class="rounded-xl overflow-hidden border border-slate-700 h-60">
        <iframe id="mapFrame" class="w-full h-full border-0" loading="lazy" src="https://www.google.com/maps?q=Solwezi%2C%20Zambia&output=embed"></iframe>
      </div>
    </div>
  </div>

  <!-- Legal Modal -->
  <div id="legalModal" class="fixed inset-0 z-50 hidden bg-slate-950/85 flex items-center justify-center p-4">
    <div class="panel rounded-2xl max-w-2xl w-full p-5 space-y-3 max-h-[85vh] overflow-y-auto">
      <div class="flex justify-between items-center">
        <h3 id="legalTitle" class="font-extrabold text-base">Legal</h3>
        <button type="button" onclick="closeModal('legalModal')" class="text-slate-400">✕</button>
      </div>
      <div id="legalBody" class="text-xs text-slate-300 space-y-3 leading-relaxed"></div>
    </div>
  </div>

  <script>
    const GCV_RATE = 314159;
    const COUNTRIES = [
      ["", "All Countries (Global)"], ["ZM", "Zambia"], ["BI", "Burundi"], ["RW", "Rwanda"],
      ["CD", "DR Congo"], ["KE", "Kenya"], ["UG", "Uganda"], ["TZ", "Tanzania"],
      ["NG", "Nigeria"], ["GH", "Ghana"], ["ZA", "South Africa"], ["US", "United States"], ["GB", "United Kingdom"]
    ];
    const CATEGORIES = ["All", "Electronics", "Groceries", "Agriculture", "Livestock", "Fashion", "Home & Kitchen", "Digital Goods", "Services", "Vehicles", "Health", "Crafts"];

    const toPi7 = v => Number.isFinite(Number(v)) ? Number(Number(v).toFixed(7)) : 0;
    const fmtPi = v => toPi7(v).toFixed(7) + " π";
    const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));

    function svgThumb(label, c1, c2) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="340"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="600" height="340" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#f8fafc" font-family="Arial,sans-serif" font-weight="800" font-size="26">${label}</text></svg>`;
      return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
    }

    const DEFAULTS = [
      { id:"p1", title:"Organic Solwezi Potatoes (25kg)", usdPrice:3769908, priceMode:"usd_live", pricePi:12, category:"Agriculture", seller:"@omer25091", location:"Solwezi, Zambia", desc:"Fresh irrigated potatoes.", image:svgThumb("SOLWEZI POTATOES","#065f46","#0f172a") },
      { id:"p2", title:"Solar LED Lantern & Powerbank", usdPrice:5811941.5, priceMode:"usd_live", pricePi:18.5, category:"Electronics", seller:"@omer25091", location:"Solwezi, Zambia", desc:"Dual USB solar lantern.", image:svgThumb("SOLAR LANTERN","#1e3a8a","#0f172a") },
      { id:"p3", title:"Refined Cooking Oil (5L)", usdPrice:2984510.5, priceMode:"usd_live", pricePi:9.5, category:"Groceries", seller:"@omer25091", location:"Solwezi, Zambia", desc:"Sealed 5L cooking oil.", image:svgThumb("COOKING OIL 5L","#78350f","#0f172a") }
    ];

    let products = JSON.parse(localStorage.getItem("mm_prod_v8") || "null") || DEFAULTS;
    let cart = JSON.parse(localStorage.getItem("mm_cart_v8") || "[]");
    let orders = JSON.parse(localStorage.getItem("mm_ord_v8") || "[]");
    let sessionUser = JSON.parse(localStorage.getItem("mm_user_v8") || "null");
    let activeCat = "All";
    let editingId = null;
    let piUser = null, piReady = false, pendingImg = "";
    let rateMode = localStorage.getItem("mm_rate_mode_v8") || "gcv";
    let piUsdRate = Number(localStorage.getItem("mm_rate_v8") || String(GCV_RATE));
    if (!Number.isFinite(piUsdRate) || piUsdRate <= 0) piUsdRate = GCV_RATE;

    const effPi = p => (p.priceMode === "usd_live" && p.usdPrice > 0 && piUsdRate > 0) ? toPi7(p.usdPrice / piUsdRate) : toPi7(p.pricePi);
    const effUsd = p => (p.priceMode === "usd_live" && p.usdPrice > 0) ? Number(p.usdPrice) : (effPi(p) * piUsdRate);

    function persistProducts(){
      try { localStorage.setItem("mm_prod_v8", JSON.stringify(products)); } catch(_){}
    }

    function openModal(id){ document.getElementById(id)?.classList.remove("hidden"); }
    function closeModal(id){ document.getElementById(id)?.classList.add("hidden"); }
    function dismissWelcome(){ localStorage.setItem("mm_welcome_dismissed_v8","1"); document.getElementById("welcomeBanner")?.classList.add("hidden"); }

    function initSelectors() {
      const cSel = document.getElementById("countrySelect");
      cSel.innerHTML = COUNTRIES.map(([k,v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
      cSel.value = localStorage.getItem("mm_country_v8") || "ZM";
      saveCountry();
      document.getElementById("categorySelect").innerHTML = CATEGORIES.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
      document.getElementById("sCat").innerHTML = CATEGORIES.filter(c => c !== "All").map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
      renderPills();
    }

    function saveCountry() {
      const cSel = document.getElementById("countrySelect");
      localStorage.setItem("mm_country_v8", cSel.value);
      document.getElementById("regionBadge").textContent = "Region: " + (cSel.options[cSel.selectedIndex]?.text || "Global");
    }

    function renderPills() {
      document.getElementById("categoryPills").innerHTML = CATEGORIES.map(c =>
        `<button type="button" onclick="setCat('${esc(c)}')" class="px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap ${c === activeCat ? "bg-emerald-400 text-slate-950 font-extrabold" : "bg-slate-800 text-slate-300"}">${esc(c)}</button>`
      ).join("");
    }
    function setCat(c){ activeCat = c; document.getElementById("categorySelect").value = c; renderPills(); renderProducts(); }
    function syncCategory(){ activeCat = document.getElementById("categorySelect").value; renderPills(); renderProducts(); }

    function renderProducts() {
      const q = (document.getElementById("searchInput").value || "").toLowerCase().trim();
      const sort = document.getElementById("sortSelect").value;
      let list = products.filter(p => (activeCat === "All" || p.category === activeCat) && (!q || (p.title + p.seller + p.category + (p.location||"")).toLowerCase().includes(q)));
      if (sort === "asc") list.sort((a,b) => effPi(a) - effPi(b));
      if (sort === "desc") list.sort((a,b) => effPi(b) - effPi(a));
      if (sort === "newest") list = [...list].reverse();
      document.getElementById("countBadge").textContent = `${list.length} items`;

      document.getElementById("productsGrid").innerHTML = list.map(p => {
        const pi = effPi(p);
        const usd = effUsd(p);
        return `<article class="card rounded-2xl overflow-hidden flex flex-col justify-between">
          <div>
            <img src="${esc(p.image || svgThumb(p.category,'#1e293b','#020617'))}" alt="${esc(p.title)}" class="w-full h-40 object-cover bg-slate-950" />
            <div class="p-3.5 space-y-1">
              <div class="flex justify-between text-[11px] text-slate-400"><span>${esc(p.category)}</span><span>${esc(p.seller)}</span></div>
              <h3 class="font-extrabold text-sm">${esc(p.title)}</h3>
              <p class="text-xs text-slate-400">${esc(p.desc || "")}</p>
            </div>
          </div>
          <div class="px-3.5 pb-3.5 pt-2 border-t border-slate-800 space-y-2">
            <div class="flex items-center justify-between">
              <div>
                <div class="text-xs font-extrabold text-amber-300 font-mono">${fmtPi(pi)}</div>
                <div class="text-[10px] text-slate-400">≈ $${usd.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})} USD</div>
              </div>
              <button type="button" onclick="addCart('${esc(p.id)}')" class="px-3 py-1.5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs">Add to Cart</button>
            </div>
            <div class="flex gap-2">
              <button type="button" onclick="openSellerModal('${esc(p.id)}')" class="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold text-xs">Edit</button>
              <button type="button" onclick="deleteProduct('${esc(p.id)}')" class="flex-1 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-semibold text-xs">Delete</button>
            </div>
          </div>
        </article>`;
      }).join("");
    }

    function openSellerModal(id){
      editingId = id || null;
      const p = editingId ? products.find(x => x.id === editingId) : null;
      document.getElementById("sellerModalTitle").textContent = p ? "Edit Listing" : "Seller Studio";
      document.getElementById("saveListingBtn").textContent = p ? "Save Changes" : "Publish Listing";
      document.getElementById("sTitle").value = p?.title || "";
      document.getElementById("sMode").value = p?.priceMode || "usd_live";
      document.getElementById("sCat").value = p?.category || "Electronics";
      document.getElementById("sUsd").value = p?.usdPrice || "";
      document.getElementById("sPi").value = p ? effPi(p).toFixed(7) : "";
      document.getElementById("sLoc").value = p?.location || "Solwezi, Zambia";
      document.getElementById("sDesc").value = p?.desc || "";
      pendingImg = p?.image || "";
      if (pendingImg) {
        document.getElementById("imgPreview").src = pendingImg;
        document.getElementById("imgPreviewWrap").classList.remove("hidden");
      } else {
        document.getElementById("imgPreviewWrap").classList.add("hidden");
      }
      toggleSellerMode();
      openModal("sellerModal");
    }

    function deleteProduct(id){
      if (!confirm("Delete this listing?")) return;
      products = products.filter(p => p.id !== id);
      cart = cart.filter(c => c.id !== id);
      persistProducts();
      localStorage.setItem("mm_cart_v8", JSON.stringify(cart));
      updateCounts();
      renderProducts();
    }

    function addCart(id){
      const p = products.find(x => x.id === id); if (!p) return;
      const ex = cart.find(x => x.id === id);
      if (ex) { ex.qty += 1; ex.pricePi = effPi(p); } else cart.push({ id:p.id, title:p.title, pricePi:effPi(p), qty:1 });
      localStorage.setItem("mm_cart_v8", JSON.stringify(cart));
      updateCounts(); openCartModal();
    }
    function removeCart(id){ cart = cart.filter(x => x.id !== id); localStorage.setItem("mm_cart_v8", JSON.stringify(cart)); updateCounts(); openCartModal(); }
    function updateCounts(){
      document.getElementById("cartCount").textContent = cart.reduce((s,x)=>s+x.qty,0);
      document.getElementById("ordersCount").textContent = orders.length;
      document.getElementById("sessionBadge").textContent = sessionUser?.label || "Mainnet";
    }

    function openCartModal(){
      cart = cart.map(item => {
        const p = products.find(x => x.id === item.id);
        return p ? { ...item, pricePi: effPi(p) } : item;
      });
      localStorage.setItem("mm_cart_v8", JSON.stringify(cart));
      document.getElementById("cartItems").innerHTML = cart.length ? cart.map(i =>
        `<div class="flex justify-between items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs">
          <div><div class="font-bold">${esc(i.title)}</div><div class="text-slate-400 font-mono">${i.qty} × ${fmtPi(i.pricePi)}</div></div>
          <div class="flex items-center gap-2"><span class="text-emerald-300 font-mono font-bold">${fmtPi(toPi7(i.pricePi*i.qty))}</span><button type="button" onclick="removeCart('${esc(i.id)}')" class="text-rose-400">✕</button></div>
        </div>`
      ).join("") : `<p class="text-xs text-slate-400">Cart is empty.</p>`;
      const total = toPi7(cart.reduce((s,i)=>s+toPi7(i.pricePi*i.qty),0));
      document.getElementById("cartTotal").textContent = fmtPi(total);
      const badge = document.getElementById("piScopeBadge");
      const warn = document.getElementById("piWarnBox");
      if (piReady && piUser) { badge.textContent = `✓ @${piUser.username}`; warn.classList.add("hidden"); }
      else { badge.textContent = "Pi Auth Required"; warn.classList.remove("hidden"); }
      openModal("cartModal");
    }

    function openOrdersModal(){
      document.getElementById("ordersList").innerHTML = orders.length ? orders.map(o =>
        `<div class="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
          <div class="flex justify-between font-mono font-bold text-emerald-300"><span>#${esc(o.id)}</span><span>${fmtPi(o.totalPi)}</span></div>
          <div>${esc(o.buyer.name)} • ${esc(o.buyer.address)}</div>
          <div class="text-amber-300 break-all">TXID: ${esc(o.txid)}</div>
        </div>`
      ).join("") : `<p class="text-slate-400">No Mainnet receipts yet.</p>`;
      openModal("ordersModal");
    }

    function toggleSellerMode(){
      const usd = document.getElementById("sMode").value === "usd_live";
      document.getElementById("sUsd").classList.toggle("hidden", !usd);
      document.getElementById("sPi").readOnly = usd;
      updateSellerPreview();
    }
    function updateSellerPreview(){
      const usdMode = document.getElementById("sMode").value === "usd_live";
      const usd = parseFloat(document.getElementById("sUsd").value);
      const piEl = document.getElementById("sPi");
      if (usdMode) {
        if (usd > 0 && piUsdRate > 0) { const v = toPi7(usd / piUsdRate); piEl.value = v.toFixed(7); document.getElementById("sPreviewText").textContent = `$${usd.toLocaleString()} = ${v.toFixed(7)} π`; }
        else { piEl.value = ""; document.getElementById("sPreviewText").textContent = "Auto-converts to 7-decimal π"; }
      } else {
        const v = toPi7(parseFloat(piEl.value));
        document.getElementById("sPreviewText").textContent = v > 0 ? `Fixed: ${v.toFixed(7)} π (≈ $${(v*piUsdRate).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})})` : "Enter 7-decimal π";
      }
    }
    function onImgSelect(e){
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          const scale = Math.min(1, 720 / img.width);
          c.width = img.width * scale; c.height = img.height * scale;
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          pendingImg = c.toDataURL("image/jpeg", 0.78);
          document.getElementById("imgPreview").src = pendingImg;
          document.getElementById("imgPreviewWrap").classList.remove("hidden");
        };
        img.src = r.result;
      };
      r.readAsDataURL(f);
    }
    function clearImg(){ pendingImg = ""; document.getElementById("imgPreviewWrap").classList.add("hidden"); }

    function saveListing(){
      const title = document.getElementById("sTitle").value.trim();
      const mode = document.getElementById("sMode").value;
      const usd = parseFloat(document.getElementById("sUsd").value);
      const pi = toPi7(parseFloat(document.getElementById("sPi").value));
      if (!title || pi <= 0) return alert("Enter title and valid Pi price.");
      const data = {
        id: editingId || ("p_" + Date.now()),
        title,
        priceMode: mode,
        usdPrice: mode === "usd_live" ? usd : null,
        pricePi: pi,
        category: document.getElementById("sCat").value,
        location: document.getElementById("sLoc").value.trim() || "Solwezi, Zambia",
        desc: document.getElementById("sDesc").value.trim() || "Verified global listing.",
        seller: sessionUser?.label || "@omer25091",
        image: pendingImg || svgThumb(title.slice(0,20),"#065f46","#0f172a")
      };
      if (editingId) {
        products = products.map(p => p.id === editingId ? data : p);
      } else {
        products.unshift(data);
      }
      persistProducts();
      clearImg(); editingId = null; closeModal("sellerModal"); renderProducts();
    }

    function signInEmail(){
      const em = document.getElementById("emailInput").value.trim();
      if (!em.includes("@")) return;
      sessionUser = { type:"email", label:em };
      localStorage.setItem("mm_user_v8", JSON.stringify(sessionUser));
      updateCounts(); closeModal("authModal");
    }

    function initPi(){ if (window.Pi?.init) window.Pi.init({ version:"2.0", sandbox:false }); }

    async function signInPi(fromCart){
      initPi();
      const st = document.getElementById(fromCart ? "payStatus" : "authStatus");
      if (!window.Pi?.authenticate) { if (st) st.textContent = "Open inside Pi Browser to authenticate Pi Wallet."; return false; }
      try {
        const auth = await window.Pi.authenticate(["username","payments"], p => fetch("/api/pi/incomplete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentId:p?.identifier,txid:p?.transaction?.txid})}).catch(()=>{}));
        piUser = auth.user; piReady = true;
        sessionUser = { type:"pi", label:"@"+(auth.user?.username||"pioneer") };
        localStorage.setItem("mm_user_v8", JSON.stringify(sessionUser));
        updateCounts();
        if (fromCart) openCartModal(); else closeModal("authModal");
        return true;
      } catch(e){ if (st) st.textContent = e?.message || "Pi sign-in failed."; return false; }
    }

    async function payWithPi(){
      const name = document.getElementById("buyerName").value.trim();
      const phone = document.getElementById("buyerPhone").value.trim();
      const address = document.getElementById("buyerAddress").value.trim();
      const st = document.getElementById("payStatus");
      if (!cart.length || !name || !phone || !address) { st.textContent = "Complete cart & buyer profile."; return; }
      initPi();
      if (!window.Pi?.createPayment) { st.textContent = "Open inside Pi Browser to execute Mainnet escrow payments."; return; }
      if (!piReady && !(await signInPi(true))) return;
      const totalPi = toPi7(cart.reduce((s,i)=>s+toPi7(i.pricePi*i.qty),0));
      st.textContent = "Requesting Pi Wallet approval...";
      window.Pi.createPayment({ amount:totalPi, memo:`MM MARKET (${name})`, metadata:{ buyer:{name,phone,address} } }, {
        onReadyForServerApproval: async paymentId => {
          const r = await fetch("/api/pi/approve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentId})});
          if (!r.ok) { const msg = await r.text().catch(()=>"Approval failed"); st.textContent = `Approve error (${r.status}): ${msg}`; throw new Error(msg); }
        },
        onReadyForServerCompletion: async (paymentId, txid) => {
          const r = await fetch("/api/pi/complete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentId,txid})});
          if (!r.ok) { const msg = await r.text().catch(()=>"Completion failed"); st.textContent = `Complete error (${r.status}): ${msg}`; throw new Error(msg); }
          orders.unshift({ id:String(paymentId).slice(-8), totalPi, txid, buyer:{name,phone,address} });
          localStorage.setItem("mm_ord_v8", JSON.stringify(orders));
          cart = []; localStorage.setItem("mm_cart_v8", "[]");
          updateCounts(); st.textContent = "Paid on Pi Mainnet! Receipt saved in Orders.";
        },
        onCancel: () => { st.textContent = "Payment cancelled."; },
        onError: e => { st.textContent = (e?.message || "Payment error") + " — check Cloudflare Worker /api/pi/approve & PI_API_KEY."; }
      });
    }

    function updateRateBadge(){
      document.getElementById("liveRateBadge").textContent = `1 π = $${piUsdRate.toLocaleString(undefined,{minimumFractionDigits:4,maximumFractionDigits:4})} USD`;
      updateSellerPreview(); renderProducts();
    }
    function resetConsensus(){
      rateMode = "gcv"; piUsdRate = GCV_RATE;
      localStorage.setItem("mm_rate_mode_v8","gcv"); localStorage.setItem("mm_rate_v8",String(GCV_RATE));
      document.getElementById("rateMode").value = "gcv";
      document.getElementById("customRateInput").classList.add("hidden");
      updateRateBadge();
    }
    function handleRateMode(){
      rateMode = document.getElementById("rateMode").value;
      localStorage.setItem("mm_rate_mode_v8", rateMode);
      const inp = document.getElementById("customRateInput");
      if (rateMode === "gcv") { piUsdRate = GCV_RATE; localStorage.setItem("mm_rate_v8",String(GCV_RATE)); inp.classList.add("hidden"); updateRateBadge(); }
      else { inp.classList.remove("hidden"); inp.value = piUsdRate; }
    }
    function applyCustomRate(){
      const v = parseFloat(document.getElementById("customRateInput").value);
      if (v > 0) { piUsdRate = v; localStorage.setItem("mm_rate_v8",String(v)); updateRateBadge(); }
    }

    function updateMap(){ document.getElementById("mapFrame").src = "https://www.google.com/maps?q=" + encodeURIComponent(document.getElementById("mapInput").value || "Solwezi, Zambia") + "&output=embed"; }

    function openLegal(type){
      document.getElementById("legalTitle").textContent = type === "privacy" ? "Privacy Policy — MM MARKET" : "Terms of Service — MM MARKET";
      document.getElementById("legalBody").innerHTML = type === "privacy"
        ? `<p><strong>1. Data Collected:</strong> MM MARKET (@omer25091) uses Pi SDK authentication and buyer delivery details solely for order fulfillment and escrow verification.</p>
           <p><strong>2. Storage:</strong> Listings, cart items, and receipts remain in your browser storage; escrow approval runs via Cloudflare Worker endpoints.</p>`
        : `<p><strong>1. Escrow:</strong> Payments execute on Pi Mainnet with 7-decimal precision (0.0000001 π) via /api/pi/approve and /api/pi/complete.</p>
           <p><strong>2. Pricing & Seller Control:</strong> Prices sync to the active π rate (default $314,159 USD) unless set to Fixed Pi; sellers may edit or delete their listings.</p>`;
      openModal("legalModal");
    }

    document.addEventListener("DOMContentLoaded", () => {
      if (localStorage.getItem("mm_welcome_dismissed_v8") === "1") document.getElementById("welcomeBanner")?.classList.add("hidden");
      initSelectors(); toggleSellerMode(); updateCounts();
      document.getElementById("rateMode").value = rateMode;
      if (rateMode === "custom") document.getElementById("customRateInput").classList.remove("hidden");
      updateRateBadge();
      initPi();
      if (window.Pi?.authenticate) signInPi(false);
    });
  </script>
</body>
</html>
