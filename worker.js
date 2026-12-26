 const DEFAULT_PRODUCTS = [
  {
    id: "p1",
    title: "Organic Solwezi Potatoes (25kg)",
    usdPrice: 14.50,
    category: "Agriculture",
    seller: "@omer25091",
    country: "Zambia",
    city: "Solwezi",
    location: "Solwezi, Zambia",
    desc: "Freshly harvested irrigated potatoes, farm-gate graded.",
    image: "https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=75"
  },
  {
    id: "p2",
    title: "Solar LED Lantern & Powerbank",
    usdPrice: 22.00,
    category: "Electronics",
    seller: "@omer25091",
    country: "Zambia",
    city: "Solwezi",
    location: "Solwezi, Zambia",
    desc: "Rechargeable solar lamp with USB output for phones.",
    image: "https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=900&q=75"
  },
  {
    id: "p3",
    title: "Refined Cooking Oil (5L)",
    usdPrice: 10.80,
    category: "Groceries",
    seller: "@omer25091",
    country: "Zambia",
    city: "Solwezi",
    location: "Solwezi, Zambia",
    desc: "Factory-sealed 5-liter cooking oil for households & retail.",
    image: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=900&q=75"
  }
];

function enrichLocation(item) {
  const country = String(item.country || "").trim();
  const city = String(item.city || "").trim();
  let location = String(item.location || "").trim();

  if (city && country) {
    location = `${city}, ${country}`;
  } else if (country) {
    location = country;
  } else if (!location) {
    location = "Global";
  }

  return {
    ...item,
    country: country || (location.includes(",") ? location.split(",").pop().trim() : "Zambia"),
    city: city || (location.includes(",") ? location.split(",")[0].trim() : ""),
    location
  };
}

async function getProducts(env) {
  if (!env.MARKET_KV) return DEFAULT_PRODUCTS;
  const raw = await env.MARKET_KV.get("products_list");
  if (!raw) {
    await env.MARKET_KV.put("products_list", JSON.stringify(DEFAULT_PRODUCTS));
    return DEFAULT_PRODUCTS;
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(enrichLocation) : DEFAULT_PRODUCTS;
  } catch {
    return DEFAULT_PRODUCTS;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === "/api/products") {
      if (request.method === "GET") {
        const list = await getProducts(env);
        return new Response(JSON.stringify(list), {
          status: 200,
          headers: { "Content-Type": "application/json", ...cors },
        });
      }

      if (request.method === "POST") {
        if (!env.MARKET_KV) {
          return new Response(JSON.stringify({ error: "MARKET_KV binding missing in Cloudflare" }), {
            status: 500,
            headers: { "Content-Type": "application/json", ...cors },
          });
        }
        const rawItem = await request.json();
        const item = enrichLocation(rawItem);
        const list = await getProducts(env);
        list.unshift(item);
        await env.MARKET_KV.put("products_list", JSON.stringify(list));
        return new Response(JSON.stringify({ ok: true, item }), {
          status: 201,
          headers: { "Content-Type": "application/json", ...cors },
        });
      }

      if (request.method === "PUT") {
        if (!env.MARKET_KV) {
          return new Response(JSON.stringify({ error: "MARKET_KV binding missing" }), {
            status: 500,
            headers: { "Content-Type": "application/json", ...cors },
          });
        }
        const updated = await request.json();
        let list = await getProducts(env);
        list = list.map(p => (p.id === updated.id ? enrichLocation({ ...p, ...updated }) : p));
        await env.MARKET_KV.put("products_list", JSON.stringify(list));
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...cors },
        });
      }

      if (request.method === "DELETE") {
        if (!env.MARKET_KV) {
          return new Response(JSON.stringify({ error: "MARKET_KV binding missing" }), {
            status: 500,
            headers: { "Content-Type": "application/json", ...cors },
          });
        }
        const id = url.searchParams.get("id");
        let list = await getProducts(env);
        list = list.filter(p => p.id !== id);
        await env.MARKET_KV.put("products_list", JSON.stringify(list));
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...cors },
        });
      }
    }

    if (request.method === "POST" && (
      url.pathname === "/api/pi/approve" ||
      url.pathname === "/api/pi/complete" ||
      url.pathname === "/api/pi/incomplete"
    )) {
      try {
        const apiKey = env.PI_API_KEY;
        if (!apiKey) {
          return new Response(JSON.stringify({ error: "Missing PI_API_KEY secret" }), {
            status: 500,
            headers: { "Content-Type": "application/json", ...cors },
          });
        }
        const body = await request.json().catch(() => ({}));
        const paymentId = body.paymentId;
        const txid = body.txid;
        if (!paymentId) {
          return new Response(JSON.stringify({ error: "Missing paymentId" }), {
            status: 400,
            headers: { "Content-Type": "application/json", ...cors },
          });
        }
        if (url.pathname === "/api/pi/incomplete") {
          return new Response(JSON.stringify({ ok: true, received: paymentId }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...cors },
          });
        }
        const action = url.pathname.endsWith("/approve") ? "approve" : "complete";
        const piRes = await fetch(`https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/${action}`, {
          method: "POST",
          headers: {
            "Authorization": `Key ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: action === "complete" ? JSON.stringify({ txid }) : undefined,
        });
        const text = await piRes.text();
        return new Response(text || JSON.stringify({ ok: piRes.ok }), {
          status: piRes.status,
          headers: { "Content-Type": "application/json", ...cors },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err?.message || "Worker error" }), {
          status: 500,
          headers: { "Content-Type": "application/json", ...cors },
        });
      }
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404, headers: cors });
  },
};
