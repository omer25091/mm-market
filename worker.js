 export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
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
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        const body = await request.json().catch(() => ({}));
        const paymentId = body.paymentId;
        const txid = body.txid;

        if (!paymentId) {
          return new Response(JSON.stringify({ error: "Missing paymentId" }), {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        if (url.pathname === "/api/pi/incomplete") {
          return new Response(JSON.stringify({ ok: true, received: paymentId }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        const action = url.pathname.endsWith("/approve") ? "approve" : "complete";
        const piUrl = `https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/${action}`;
        const payload = action === "complete" ? JSON.stringify({ txid }) : undefined;

        const piRes = await fetch(piUrl, {
          method: "POST",
          headers: {
            "Authorization": `Key ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: payload,
        });

        const text = await piRes.text();
        return new Response(text || JSON.stringify({ ok: piRes.ok }), {
          status: piRes.status,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err?.message || "Worker payment error" }), {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not found", { status: 404, headers: corsHeaders });
  },
};
