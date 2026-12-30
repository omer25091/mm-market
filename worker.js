 export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (path === "/api/health") {
      const kv = getKV(env);
      return json({ ok: true, kvBound: Boolean(kv), time: new Date().toISOString() });
    }

    if (path === "/api/products") {
      return handleProducts(request, env, url);
    }

    if (path === "/api/promos") {
      return handlePromos(request, env, url);
    }

    if (path === "/api/social") {
      return handleSocial(request, env);
    }

    if (path === "/api/subscribers") {
      return handleSubscribers(request, env);
    }

    if (path.startsWith("/api/pi/")) {
      return json({ ok: true, route: path });
    }

    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404 || !path.startsWith("/api/")) {
        const headers = new Headers(assetRes.headers);
        headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        headers.set("CDN-Cache-Control", "no-store");
        return new Response(assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers
        });
      }
    }

    return json({ ok: false, error: "Not found" }, 404);
  }
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "CDN-Cache-Control": "no-store"
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders()
    }
  });
}

function getKV(env) {
  return env.MARKET_KV || env.MM_KV || null;
}

async function readProducts(kv) {
  const raw = await kv.get("products_v1", { type: "json" });
  return Array.isArray(raw) ? raw : [];
}

async function writeProducts(kv, list) {
  await kv.put("products_v1", JSON.stringify(list));
}

async function handleProducts(request, env, url) {
  const kv = getKV(env);
  if (!kv) {
    return json({ ok: false, error: "Missing MARKET_KV binding in Worker settings." }, 500);
  }

  try {
    if (request.method === "GET") {
      const list = await readProducts(kv);
      return json(list, 200);
    }

    if (request.method === "POST" || request.method === "PUT") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return json({ ok: false, error: "Invalid JSON payload." }, 400);
      }

      const title = String(body.title || "").trim();
      const usdPrice = Number(body.usdPrice);
      if (!title || !Number.isFinite(usdPrice) || usdPrice <= 0) {
        return json({ ok: false, error: "Title and valid usdPrice are required." }, 400);
      }

      const item = {
        id: String(body.id || ("p_" + Date.now())),
        title,
        usdPrice,
        category: String(body.category || "Groceries"),
        seller: String(body.seller || "@omer25091"),
        country: String(body.country || "Zambia"),
        city: String(body.city || ""),
        location: String(body.location || body.country || "Zambia"),
        shippingScope: String(body.shippingScope || "Local Pickup"),
        shippingFeeUsd: Number(body.shippingFeeUsd || 0),
        stock: Number.isFinite(Number(body.stock)) ? Number(body.stock) : 10,
        desc: String(body.desc || ""),
        image: String(body.image || ""),
        fallback: String(body.fallback || ""),
        updatedAt: new Date().toISOString()
      };

      const current = await readProducts(kv);
      const exists = current.some(p => p.id === item.id);
      const nextList = exists
        ? current.map(p => (p.id === item.id ? item : p))
        : [item, ...current];

      await writeProducts(kv, nextList);
      return json({ ok: true, item, count: nextList.length }, 200);
    }

    if (request.method === "DELETE") {
      let id = url.searchParams.get("id") || "";
      if (!id) {
        const body = await request.json().catch(() => ({}));
        id = String(body?.id || "");
      }
      if (!id) {
        return json({ ok: false, error: "Missing product id." }, 400);
      }

      const current = await readProducts(kv);
      const nextList = current.filter(p => p.id !== id);
      await writeProducts(kv, nextList);
      return json({ ok: true, deletedId: id, count: nextList.length }, 200);
    }

    return json({ ok: false, error: "Method not allowed." }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "KV operation failed." }, 500);
  }
}

async function handlePromos(request, env, url) {
  const kv = getKV(env);
  if (!kv) return json({ ok: false, error: "Missing MARKET_KV binding." }, 500);

  try {
    const existing = (await kv.get("promos_v1", { type: "json" })) || [];
    const list = Array.isArray(existing) ? existing : [];

    if (request.method === "GET") {
      return json({ ok: true, promos: list }, 200);
    }

    if (request.method === "DELETE") {
      const id = url.searchParams.get("id") || "";
      const nextList = id ? list.filter(x => x.id !== id) : list;
      await kv.put("promos_v1", JSON.stringify(nextList));
      return json({ ok: true, promos: nextList }, 200);
    }

    if (request.method === "POST" || request.method === "PUT") {
      const body = await request.json().catch(() => ({}));
      const action = body?.action || "add";
      const payload = body?.payload;
      let nextList = list;

      if (action === "add") {
        const incoming = Array.isArray(payload) ? payload : (payload ? [payload] : []);
        const ids = new Set(incoming.map(x => x.id));
        nextList = [...incoming, ...list.filter(x => !ids.has(x.id))].slice(0, 40);
      } else if (action === "delete" && payload?.id) {
        nextList = list.filter(x => x.id !== payload.id);
      } else if (action === "replace" && Array.isArray(payload)) {
        nextList = payload.slice(0, 40);
      }

      await kv.put("promos_v1", JSON.stringify(nextList));
      return json({ ok: true, promos: nextList }, 200);
    }

    return json({ ok: false, error: "Method not allowed." }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Promo KV error." }, 500);
  }
}

async function handleSocial(request, env) {
  const kv = getKV(env);
  if (!kv) return json({ ok: false, error: "Missing MARKET_KV binding." }, 500);

  const defaultState = { users: [], stories: [], posts: [], messages: [] };
  try {
    const state = Object.assign(
      defaultState,
      (await kv.get("social_v1", { type: "json" })) || {}
    );

    if (request.method === "GET") {
      return json(state, 200);
    }

    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const action = body?.action;
      const p = body?.payload || {};

      if (action === "register_user" && p.handle) {
        if (!state.users.some(u => u.handle?.toLowerCase() === String(p.handle).toLowerCase())) {
          state.users.unshift({ handle: p.handle, country: p.country || "Zambia" });
        }
      } else if (action === "add_story" && p.id) {
        state.stories = [p, ...state.stories.filter(s => s.id !== p.id)].slice(0, 30);
      } else if (action === "add_post" && p.id) {
        state.posts = [p, ...state.posts.filter(x => x.id !== p.id)].slice(0, 100);
      } else if (action === "like_post" && p.id) {
        state.posts = state.posts.map(x => x.id === p.id ? { ...x, likes: (x.likes || 0) + 1 } : x);
      } else if (action === "comment_post" && p.id && p.comment) {
        state.posts = state.posts.map(x => x.id === p.id ? { ...x, comments: [...(x.comments || []), p.comment] } : x);
      } else if (action === "delete_post" && p.id) {
        state.posts = state.posts.filter(x => x.id !== p.id);
      } else if (action === "send_dm" && p.id) {
        state.messages = [...state.messages, p].slice(-200);
      }

      await kv.put("social_v1", JSON.stringify(state));
      return json(state, 200);
    }

    return json({ ok: false, error: "Method not allowed." }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Social KV error." }, 500);
  }
}

async function handleSubscribers(request, env) {
  const kv = getKV(env);
  if (!kv) return json({ ok: false, error: "Missing MARKET_KV binding." }, 500);

  try {
    const list = (await kv.get("subscribers_v1", { type: "json" })) || [];
    if (request.method === "GET") return json({ ok: true, count: list.length }, 200);

    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const email = String(body?.email || "").trim().toLowerCase();
      if (!email.includes("@")) return json({ ok: false, error: "Invalid email." }, 400);

      if (!list.some(s => s.email === email)) {
        list.push({ email, country: String(body?.country || "Zambia"), createdAt: new Date().toISOString() });
        await kv.put("subscribers_v1", JSON.stringify(list));
      }
      return json({ ok: true, count: list.length }, 200);
    }

    return json({ ok: false, error: "Method not allowed." }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Subscribers KV error." }, 500);
  }
}
