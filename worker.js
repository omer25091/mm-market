 const PI_API = "https://api.minepi.com";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS }
  });

const escHtml = s =>
  String(s ?? "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));

function getKv(env) {
  return env.MARKET_KV || env.MM_KV || null;
}

function parseDataUrlImage(dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) return null;
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return null;
  const meta = dataUrl.slice(5, comma);
  const isBase64 = meta.includes(";base64");
  const mime = meta.split(";")[0] || "image/jpeg";
  const payload = dataUrl.slice(comma + 1);
  if (!isBase64) return null;
  const bin = atob(payload);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { mime, bytes };
}

async function getSubscribers(env) {
  const kv = getKv(env);
  if (!kv) return [];
  const raw = await kv.get("subscribers_v1");
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

async function saveSubscriber(env, email, country = "Zambia") {
  const kv = getKv(env);
  if (!kv) return false;
  const clean = String(email || "").trim().toLowerCase();
  if (!clean.includes("@") || clean.length > 180) return false;
  const list = await getSubscribers(env);
  if (!list.some(x => x.email === clean)) {
    list.unshift({ email: clean, country, createdAt: new Date().toISOString() });
    await kv.put("subscribers_v1", JSON.stringify(list.slice(0, 5000)));
  }
  return true;
}

async function sendNewProductEmails(env, origin, product) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return { sent: 0, reason: "missing_resend_api_key" };

  const subs = await getSubscribers(env);
  const emails = subs.map(s => s.email).filter(Boolean);
  if (!emails.length) return { sent: 0, reason: "no_subscribers" };

  const productUrl = `${origin}/?product=${encodeURIComponent(product.id || "")}`;
  const imageUrl =
    typeof product.image === "string" && product.image.startsWith("data:image/")
      ? `${origin}/api/product-image?id=${encodeURIComponent(product.id || "")}`
      : (product.image || `${origin}/`);

  const title = escHtml(product.title || "New Product");
  const cat = escHtml(product.category || "Marketplace");
  const seller = escHtml(product.seller || "@omer25091");
  const loc = escHtml(product.location || [product.city, product.country].filter(Boolean).join(", ") || "Global");
  const usd = Number(product.usdPrice || 0).toFixed(2);
  const ship = escHtml(
    `${product.shippingScope || "Local Pickup"} • ${
      Number(product.shippingFeeUsd || 0) > 0 ? "$" + Number(product.shippingFeeUsd).toFixed(2) + " USD" : "Free"
    }`
  );

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#0f172a;color:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #1e293b">
      <div style="padding:16px 20px;background:#064e3b;color:#ecfdf5;font-weight:800;font-size:16px">
        MM MARKET — New Product Alert
      </div>
      <img src="${escHtml(imageUrl)}" alt="${title}" style="width:100%;max-height:280px;object-fit:cover;display:block;background:#020617" />
      <div style="padding:20px">
        <div style="font-size:12px;color:#34d399;font-weight:700">${cat} • ${loc}</div>
        <h2 style="margin:6px 0 8px;font-size:20px;color:#ffffff">${title}</h2>
        <p style="margin:0 0 10px;font-size:15px;color:#fbbf24;font-weight:800">$${usd} USD • 🚚 ${ship}</p>
        <p style="margin:0 0 16px;font-size:13px;color:#cbd5e1">${escHtml(product.desc || "")}</p>
        <p style="margin:0 0 18px;font-size:12px;color:#94a3b8">Seller: ${seller}</p>
        <a href="${escHtml(productUrl)}" style="display:inline-block;padding:12px 20px;background:#34d399;color:#020617;text-decoration:none;border-radius:10px;font-weight:800;font-size:14px">
          Open in MM MARKET
        </a>
      </div>
    </div>
  `;

  let sent = 0;
  for (const to of emails.slice(0, 100)) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.RESEND_FROM || "MM MARKET <onboarding@resend.dev>",
        to: [to],
        subject: `New in MM MARKET: ${product.title || "Item"} ($${usd} USD)`,
        html
      })
    });
    if (res.ok) sent++;
  }
  return { sent };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (path === "/api/promos") {
      const kv = getKv(env);
      if (!kv) return json({ error: "KV binding missing" }, 500);

      const key = "mm_promos_global_v1";
      const raw = await kv.get(key);
      let promos = [];
      try {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) promos = parsed;
          else if (Array.isArray(parsed?.promos)) promos = parsed.promos;
        }
      } catch (_) {
        promos = [];
      }

      if (request.method === "GET") {
        return json({ promos });
      }

      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const action = body?.action;
        const payload = body?.payload;

        if (action === "add" && Array.isArray(payload)) {
          const incomingIds = new Set(payload.map(x => x?.id).filter(Boolean));
          promos = [...payload, ...promos.filter(p => !incomingIds.has(p.id))].slice(0, 30);
        } else if (action === "delete" && payload?.id) {
          promos = promos.filter(p => p.id !== payload.id);
        }

        await kv.put(key, JSON.stringify({ promos }));
        return json({ promos });
      }

      return json({ error: "Method not allowed" }, 405);
    }

    if (path === "/api/social") {
      const kv = getKv(env);
      if (!kv) return json({ error: "KV binding missing" }, 500);

      const key = "mm_social_state_v1";
      const raw = await kv.get(key);
      let state = { users: [], stories: [], posts: [], messages: [] };
      try {
        if (raw) {
          const parsed = JSON.parse(raw);
          state = {
            users: Array.isArray(parsed.users) ? parsed.users : [],
            stories: Array.isArray(parsed.stories) ? parsed.stories : [],
            posts: Array.isArray(parsed.posts) ? parsed.posts : [],
            messages: Array.isArray(parsed.messages) ? parsed.messages : []
          };
        }
      } catch (_) {}

      if (request.method === "GET") {
        return json(state);
      }

      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const { action, payload } = body || {};

        if (action === "register_user" && payload?.handle) {
          const entry = {
            handle: String(payload.handle).trim(),
            country: String(payload.country || "Global").trim(),
            lastSeen: new Date().toISOString()
          };
          const idx = state.users.findIndex(u => u.handle.toLowerCase() === entry.handle.toLowerCase());
          if (idx >= 0) state.users[idx] = entry;
          else state.users.unshift(entry);
          state.users = state.users.slice(0, 200);
        }

        if (action === "add_story" && payload) {
          state.stories.unshift(payload);
          state.stories = state.stories.slice(0, 30);
        }

        if (action === "add_post" && payload) {
          state.posts.unshift(payload);
          state.posts = state.posts.slice(0, 60);
        }

        if (action === "like_post" && payload?.id) {
          state.posts = state.posts.map(p =>
            p.id === payload.id ? { ...p, likes: (Number(p.likes) || 0) + 1 } : p
          );
        }

        if (action === "comment_post" && payload?.id && payload?.comment) {
          state.posts = state.posts.map(p =>
            p.id === payload.id
              ? { ...p, comments: [...(Array.isArray(p.comments) ? p.comments : []), payload.comment] }
              : p
          );
        }

        if (action === "delete_post" && payload?.id) {
          state.posts = state.posts.filter(p => p.id !== payload.id);
        }

        if (action === "send_dm" && payload) {
          state.messages.push(payload);
          state.messages = state.messages.slice(-200);
        }

        await kv.put(key, JSON.stringify(state));
        return json(state);
      }

      return json({ error: "Method not allowed" }, 405);
    }

    if (path === "/api/products") {
      const kv = getKv(env);
      if (!kv) return json({ error: "KV binding missing" }, 500);

      const raw = await kv.get("products_v1");
      let list = [];
      try { list = raw ? JSON.parse(raw) : []; } catch (_) { list = []; }
      if (!Array.isArray(list)) list = [];

      if (request.method === "GET") {
        return json(list);
      }

      if (request.method === "POST") {
        const item = await request.json().catch(() => null);
        if (!item || !item.title) return json({ ok: false, error: "Invalid item payload" }, 400);
        if (!item.id) item.id = "p_" + Date.now();
        list = [item, ...list.filter(p => p.id !== item.id)];
        await kv.put("products_v1", JSON.stringify(list));

        ctx?.waitUntil?.(
          sendNewProductEmails(env, url.origin, item).catch(() => ({ sent: 0 }))
        );

        return json({ ok: true, item, queuedEmails: true });
      }

      if (request.method === "PUT") {
        const item = await request.json().catch(() => null);
        if (!item || !item.id) return json({ ok: false, error: "Invalid item payload" }, 400);
        list = list.map(p => (p.id === item.id ? item : p));
        await kv.put("products_v1", JSON.stringify(list));
        return json({ ok: true, item });
      }

      if (request.method === "DELETE") {
        const id = url.searchParams.get("id");
        list = list.filter(p => p.id !== id);
        await kv.put("products_v1", JSON.stringify(list));
        return json({ ok: true, deleted: id });
      }

      return json({ error: "Method not allowed" }, 405);
    }

    if (path === "/api/product-image") {
      const kv = getKv(env);
      if (!kv) return Response.redirect(`${url.origin}/`, 302);
      const id = url.searchParams.get("id") || "";
      const raw = await kv.get("products_v1");
      let list = [];
      try { list = raw ? JSON.parse(raw) : []; } catch (_) { list = []; }
      const prod = list.find(p => p.id === id);
      if (prod?.image) {
        const parsed = parseDataUrlImage(prod.image);
        if (parsed) {
          return new Response(parsed.bytes, {
            headers: { "Content-Type": parsed.mime, "Cache-Control": "public, max-age=86400", ...CORS_HEADERS }
          });
        }
        if (prod.image.startsWith("http")) {
          return Response.redirect(prod.image, 302);
        }
      }
      return Response.redirect(`${url.origin}/`, 302);
    }

    if (path === "/api/subscribers" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const ok = await saveSubscriber(env, body.email, body.country);
      return json({ ok });
    }

    if (path.startsWith("/api/pi/")) {
      const apiKey = env.PI_API_KEY;
      if (!apiKey) return json({ error: "PI_API_KEY not configured" }, 500);
      const body = await request.json().catch(() => ({}));
      const headers = {
        Authorization: `Key ${apiKey}`,
        "Content-Type": "application/json"
      };

      if (path === "/api/pi/approve") {
        const r = await fetch(`${PI_API}/v2/payments/${body.paymentId}/approve`, { method: "POST", headers });
        return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });
      }
      if (path === "/api/pi/complete") {
        const r = await fetch(`${PI_API}/v2/payments/${body.paymentId}/complete`, {
          method: "POST",
          headers,
          body: JSON.stringify({ txid: body.txid })
        });
        return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });
      }
      if (path === "/api/pi/incomplete") {
        const r = await fetch(`${PI_API}/v2/payments/${body.paymentId}/complete`, {
          method: "POST",
          headers,
          body: JSON.stringify({ txid: body.txid })
        });
        return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404, headers: CORS_HEADERS });
  }
};
