export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const piApiKey = env.PI_SERVER_API_KEY;
    const piBase = "https://api.minepi.com/v2/payments";

    if (url.pathname === "/api/pi/approve" && request.method === "POST") {
      if (!piApiKey) {
        return json({ error: "Missing PI_SERVER_API_KEY" }, 500, corsHeaders);
      }
      const { paymentId } = await request.json().catch(() => ({}));
      if (!paymentId) return json({ error: "Missing paymentId" }, 400, corsHeaders);

      const res = await fetch(`${piBase}/${encodeURIComponent(paymentId)}/approve`, {
        method: "POST",
        headers: { Authorization: `Key ${piApiKey}` }
      });
      const data = await res.text();
      return new Response(data, {
        status: res.status,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      });
    }

    if (url.pathname === "/api/pi/complete" && request.method === "POST") {
      if (!piApiKey) {
        return json({ error: "Missing PI_SERVER_API_KEY" }, 500, corsHeaders);
      }
      const { paymentId, txid } = await request.json().catch(() => ({}));
      if (!paymentId || !txid) {
        return json({ error: "Missing paymentId or txid" }, 400, corsHeaders);
      }

      const res = await fetch(`${piBase}/${encodeURIComponent(paymentId)}/complete`, {
        method: "POST",
        headers: {
          Authorization: `Key ${piApiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ txid })
      });
      const data = await res.text();
      return new Response(data, {
        status: res.status,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      });
    }

    if (url.pathname === "/api/pi/incomplete" && request.method === "POST") {
      if (!piApiKey) {
        return json({ error: "Missing PI_SERVER_API_KEY" }, 500, corsHeaders);
      }
      const { paymentId, txid } = await request.json().catch(() => ({}));
      if (!paymentId) return json({ error: "Missing paymentId" }, 400, corsHeaders);

      if (txid) {
        const res = await fetch(`${piBase}/${encodeURIComponent(paymentId)}/complete`, {
          method: "POST",
          headers: {
            Authorization: `Key ${piApiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ txid })
        });
        const data = await res.text();
        return new Response(data, {
          status: res.status,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
      return json({ status: "acknowledged", paymentId }, 200, corsHeaders);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not found", { status: 404, headers: corsHeaders });
  }
};

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...headers }
  });
}
