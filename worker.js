 // worker.js — MM MARKET Production Worker (Cloudflare KV + Static Assets + Pi SDK + Resend)

const PRODUCTS_INDEX_KEY = "products_index_v1";
const LEGACY_PRODUCTS_KEY = "products_v1";
const PROMOS_KEY = "promos_v1";
const SOCIAL_KEY = "social_state_v1";
const SUBSCRIBERS_KEY = "subscribers_v1";
const ORDERS_KEY = "pi_orders_v1";

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    ...extra,
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders({ "Content-Type": "application/json; charset=utf-8" }),
  });
}

function getKV(env) {
  return env?.MARKET_KV || env?.MM_MARKET_KV || null;
}

async function readJsonKV(kv, key, fallback) {
  if (!kv) return fallback;
  try {
    const raw = await kv.get(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

async function writeJsonKV(kv, key, value) {
  if (!kv) throw new Error("KV namespace MARKET_KV is not bound");
  await kv.put(key, JSON.stringify(value));
}

// Reads all products from individual keys (prod:<id>) with automatic migration from legacy products_v1
async function getAllProducts(kv) {
  if (!kv) return [];

  let index = await readJsonKV(kv, PRODUCTS_INDEX_KEY, null);

  if (!Array.isArray(index)) {
    const legacy = await readJsonKV(kv, LEGACY_PRODUCTS_KEY, []);
    if (Array.isArray(legacy) && legacy.length > 0) {
      index = [];
      for (const item of legacy) {
        if (item && item.id) {
          const cleanId = String(item.id);
          await writeJsonKV(kv, `prod:${cleanId}`, item);
          index.push(cleanId);
        }
      }
      await writeJsonKV(kv, PRODUCTS_INDEX_KEY, index);
    } else {
      index = [];
    }
  }

  if (index.length === 0) return [];

  const fetched = await Promise.all(
    index.map((id) => readJsonKV(kv, `prod:${String(id)}`, null))
  );

  return fetched.filter((p) => p && typeof p === "object" && p.id);
}

async function upsertProduct(kv, rawItem) {
  if (!kv) throw new Error("MARKET_KV binding missing");
  if (!rawItem || typeof rawItem !== "object") {
    throw new Error("Invalid product payload");
  }

  const id = String(rawItem.id || `p_${Date.now()}`);
  const title = String(rawItem.title || "").trim();
  const usdPrice = Number(rawItem.usdPrice || 0);

  if (!title || !Number.isFinite(usdPrice) || usdPrice <= 0) {
    throw new Error("Product title and valid usdPrice are required");
  }

  const item = {
    id,
    title,
    usdPrice,
    category: String(rawItem.category || "Groceries"),
    seller: String(rawItem.seller || "@omer25091"),
    country: String(rawItem.country || "Zambia"),
    city: String(rawItem.city || ""),
    location: String(rawItem.location || rawItem.country || "Zambia"),
    shippingScope: String(rawItem.shippingScope || "Local Pickup"),
    shippingFeeUsd: Number(rawItem.shippingFeeUsd || 0),
    stock: Number.isFinite(Number(rawItem.stock)) ? Number(rawItem.stock) : 10,
    desc: String(rawItem.desc || ""),
    image: String(rawItem.image || ""),
    fallback: String(rawItem.fallback || ""),
    updatedAt: new Date().toISOString(),
  };

  // Store individual product separately so large photo payloads never exceed single-key limits
  await writeJsonKV(kv, `prod:${id}`, item);

  const currentIndex = await readJsonKV(kv, PRODUCTS_INDEX_KEY, []);
  const nextIndex = [
    id,
    ...(Array.isArray(currentIndex) ? currentIndex.map(String).filter((x) => x !== id) : []),
  ];
  await writeJsonKV(kv, PRODUCTS_INDEX_KEY, nextIndex);

  return item;
}

async function removeProduct(kv, id) {
  if (!kv) throw new Error("MARKET_KV binding missing");
  const cleanId = String(id || "").trim();
  if (!cleanId) return;

  try {
    await kv.delete(`prod:${cleanId}`);
  } catch {}

  const currentIndex = await readJsonKV(kv, PRODUCTS_INDEX_KEY, []);
  if (Array.isArray(currentIndex)) {
    const nextIndex = currentIndex.map(String).filter((x) => x !== cleanId);
    await writeJsonKV(kv, PRODUCTS_INDEX_KEY, nextIndex);
  }
}

async function notifySubscribers(env, kv, item) {
  const apiKey = env?.RESEND_API_KEY;
  if (!apiKey || !kv) return;

  const subs = await readJsonKV(kv, SUBSCRIBERS_KEY, []);
  if (!Array.isArray(subs) || subs.length === 0) return;

  const emails = [...new Set(subs.map((s) => String(s?.email || "").trim()).filter((e) => e.includes("@")))];
  if (emails.length === 0) return;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "MM MARKET <onboarding@resend.dev>",
        to: emails.slice(0, 50),
        subject: `New on MM MARKET: ${item.title} ($${Number(item.usdPrice).toFixed(2)} USD)`,
        html: `<p><strong>${item.title}</strong> is now listed on MM MARKET by ${item.seller} (${item.location}).</p><p>Price: $${Number(item.usdPrice).toFixed(2)} USD • Stock: ${item.stock}</p>`,
      }),
    });
  } catch {}
}

async function handleProducts(request, env, url) {
  const kv = getKV(env);
  if (!kv) {
    return json({ ok: false, error: "MARKET_KV namespace is not bound in Cloudflare Settings" }, 500);
  }

  try {
    if (request.method === "GET") {
      const list = await getAllProducts(kv);
      return json(list, 200);
    }

    if (request.method === "POST" || request.method === "PUT") {
      const body = await request.json();
      const incoming = Array.isArray(body?.products) ? body.products : [body];
      const savedItems = [];

      for (const entry of incoming) {
        const saved = await upsertProduct(kv, entry);
        savedItems.push(saved);
      }

      if (request.method === "POST" && savedItems[0]) {
        await notifySubscribers(env, kv, savedItems[0]);
      }

      return json({ ok: true, count: savedItems.length, item: savedItems[0] || null }, 200);
    }

    if (request.method === "DELETE") {
      let id = url.searchParams.get("id");
      if (!id) {
        try {
          const body = await request.json();
          id = body?.id;
        } catch {}
      }
      if (!id) return json({ ok: false, error: "Missing product id" }, 400);
      await removeProduct(kv, id);
      return json({ ok: true, deletedId: String(id) }, 200);
    }

    return json({ ok: false, error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Products API error" }, 500);
  }
}

async function handlePromos(request, env) {
  const kv = getKV(env);
  if (!kv) return json({ ok: false, error: "MARKET_KV binding missing" }, 500);

  try {
    let promos = await readJsonKV(kv, PROMOS_KEY, []);
    if (!Array.isArray(promos)) promos = [];

    if (request.method === "GET") {
      return json(promos, 200);
    }

    if (request.method === "POST") {
      const body = await request.json();
      const action = String(body?.action || "");

      if (action === "add") {
        const items = Array.isArray(body?.payload) ? body.payload : [body?.payload];
        const valid = items.filter((x) => x && x.id && x.image);
        promos = [...valid, ...promos].slice(0, 40);
        await writeJsonKV(kv, PROMOS_KEY, promos);
      } else if (action === "delete") {
        const delId = String(body?.payload?.id || "");
        promos = promos.filter((p) => String(p.id) !== delId);
        await writeJsonKV(kv, PROMOS_KEY, promos);
      }

      return json({ ok: true, promos }, 200);
    }

    return json({ ok: false, error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Promos API error" }, 500);
  }
}

async function handleSocial(request, env) {
  const kv = getKV(env);
  const defaultState = {
    users: [{ handle: "@omer25091", country: "Zambia" }],
    stories: [],
    posts: [],
    messages: [],
  };
  if (!kv) return json(defaultState, 200);

  try {
    const state = await readJsonKV(kv, SOCIAL_KEY, defaultState);
    if (!Array.isArray(state.users)) state.users = defaultState.users;
    if (!Array.isArray(state.stories)) state.stories = [];
    if (!Array.isArray(state.posts)) state.posts = [];
    if (!Array.isArray(state.messages)) state.messages = [];

    if (request.method === "GET") {
      return json(state, 200);
    }

    if (request.method === "POST") {
      const body = await request.json();
      const action = String(body?.action || "");
      const payload = body?.payload || {};

      if (action === "register_user" && payload.handle) {
        const exists = state.users.some(
          (u) => String(u.handle).toLowerCase() === String(payload.handle).toLowerCase()
        );
        if (!exists) {
          state.users.unshift({
            handle: String(payload.handle),
            country: String(payload.country || "Zambia"),
          });
        }
      } else if (action === "add_story" && payload.id) {
        state.stories.unshift(payload);
        state.stories = state.stories.slice(0, 30);
      } else if (action === "add_post" && payload.id) {
        state.posts.unshift(payload);
        state.posts = state.posts.slice(0, 60);
      } else if (action === "like_post" && payload.id) {
        state.posts = state.posts.map((p) =>
          p.id === payload.id ? { ...p, likes: Number(p.likes || 0) + 1 } : p
        );
      } else if (action === "comment_post" && payload.id && payload.comment) {
        state.posts = state.posts.map((p) =>
          p.id === payload.id
            ? { ...p, comments: [...(Array.isArray(p.comments) ? p.comments : []), payload.comment] }
            : p
        );
      } else if (action === "delete_post" && payload.id) {
        state.posts = state.posts.filter((p) => p.id !== payload.id);
      } else if (action === "send_dm" && payload.id) {
        state.messages.push(payload);
        state.messages = state.messages.slice(-200);
      }

      await writeJsonKV(kv, SOCIAL_KEY, state);
      return json(state, 200);
    }

    return json({ ok: false, error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Social API error" }, 500);
  }
}

async function handleSubscribers(request, env) {
  const kv = getKV(env);
  if (!kv) return json({ ok: false, error: "MARKET_KV binding missing" }, 500);

  try {
    let list = await readJsonKV(kv, SUBSCRIBERS_KEY, []);
    if (!Array.isArray(list)) list = [];

    if (request.method === "GET") {
      return json({ ok: true, count: list.length }, 200);
    }

    if (request.method === "POST") {
      const body = await request.json();
      const email = String(body?.email || "").trim().toLowerCase();
      if (!email.includes("@")) return json({ ok: false, error: "Invalid email" }, 400);

      if (!list.some((s) => String(s?.email).toLowerCase() === email)) {
        list.push({
          email,
          country: String(body?.country || "Zambia"),
          createdAt: new Date().toISOString(),
        });
        await writeJsonKV(kv, SUBSCRIBERS_KEY, list);
      }
      return json({ ok: true, email }, 200);
    }

    return json({ ok: false, error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Subscribers API error" }, 500);
  }
}

async function handlePiPayments(request, env, path) {
  const kv = getKV(env);
  const piApiKey = env?.PI_API_KEY || "";

  if (request.method !== "POST") {
    return json({ ok: true, route: path }, 200);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const paymentId = String(body?.paymentId || "");
    const txid = String(body?.txid || "");

    if (paymentId && piApiKey) {
      if (path.endsWith("/approve")) {
        await fetch(`https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/approve`, {
          method: "POST",
          headers: { Authorization: `Key ${piApiKey}` },
        }).catch(() => {});
      } else if (path.endsWith("/complete") && txid) {
        await fetch(`https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/complete`, {
          method: "POST",
          headers: {
            Authorization: `Key ${piApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ txid }),
        }).catch(() => {});
      }
    }

    if (kv && paymentId) {
      const orders = await readJsonKV(kv, ORDERS_KEY, []);
      const list = Array.isArray(orders) ? orders : [];
      list.unshift({
        paymentId,
        txid,
        route: path,
        updatedAt: new Date().toISOString(),
      });
      await writeJsonKV(kv, ORDERS_KEY, list.slice(0, 200));
    }

    return json({ ok: true, route: path, paymentId, txid }, 200);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Pi payment API error" }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (path === "/api/health") {
      const kv = getKV(env);
      const count = kv ? (await readJsonKV(kv, PRODUCTS_INDEX_KEY, [])).length : 0;
      return json({
        ok: true,
        kvBound: Boolean(kv),
        productsIndexed: count,
        time: new Date().toISOString(),
      });
    }

    if (path === "/api/products") {
      return handleProducts(request, env, url);
    }

    if (path === "/api/promos") {
      return handlePromos(request, env);
    }

    if (path === "/api/social") {
      return handleSocial(request, env);
    }

    if (path === "/api/subscribers") {
      return handleSubscribers(request, env);
    }

    if (path.startsWith("/api/pi/")) {
      return handlePiPayments(request, env, path);
    }

    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404 || path.startsWith("/api/")) {
        return assetRes;
      }
      // SPA fallback to index.html for non-API routes
      const indexUrl = new URL("/index.html", url.origin);
      return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    }

    return json({ ok: false, error: "Not found" }, 404);
  },
};
