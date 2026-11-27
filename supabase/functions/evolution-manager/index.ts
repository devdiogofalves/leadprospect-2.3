import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

async function getEvolutionConfig(admin: any) {
  const { data } = await admin.from("evolution_config").select("*").limit(1).maybeSingle();
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const config = await getEvolutionConfig(admin);
  if (!config?.url || !config?.api_key) {
    return json({ error: "Evolution API não configurada. Configure em /admin → Evolution." }, 400);
  }

  const evoUrl = config.url.replace(/\/$/, "");
  const evoKey = config.api_key;

  const body = await req.json().catch(() => ({}));
  const action = body.action;
  const instanceName = body.instanceName || body.instance_name || body.instance || body.whatsappInstanceId;

  try {
    // Create instance
    if (action === "create") {
      const name = instanceName;
      if (!name) return json({ error: "instanceName obrigatório" }, 400);
      const r = await fetch(`${evoUrl}/instance/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: evoKey },
        body: JSON.stringify({ instanceName: name, qrcode: true, integration: "WHATSAPP-BAILEYS" }),
      });
      const data = await r.json();
      if (!r.ok) return json({ error: data?.message || data?.error || "Erro ao criar instância" }, r.status);


      // Registra o chip no painel, vinculado ao usuário (cada cliente tem seu chip).
      // Precisamos do id para incluir no path do webhook — o worker usa esse id
      // para saber qual chip respondeu.
      const { data: chipRow } = await admin.from("whatsapp_instances").upsert({
        user_id: user.id,
        instance_name: name,
        mandrack_instance_token: data?.hash ?? "",
        status: "connecting",
        active: true,
        paused: false,
      }, { onConflict: "user_id,instance_name" }).select("id").single()
        .then((x: any) => x, () => ({ data: null }));

      // Auto-configure webhook COM o instance_id no path
      const secret = Deno.env.get("WEBHOOK_QUALIFICATION_SECRET") ?? "";
      if (secret && chipRow?.id) {
        const webhookUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/webhook-qualification/${user.id}/${chipRow.id}?token=${secret}`;
        await fetch(`${evoUrl}/webhook/set/${name}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: Deno.env.get("EVOLUTION_API_KEY") ?? "" },
          body: JSON.stringify({
            webhook: {
              enabled: true,
              url: webhookUrl,
              webhook_by_events: false,
              webhook_base64: false,
              events: ["MESSAGES_UPSERT"],
            },
          }),
        }).catch(() => {});
      }

      return json({ ok: true, instance: name, instanceName: name, chip_id: chipRow?.id ?? null, ...data });
    }

    // Get QR code
    if (action === "qr") {
      const name = instanceName || body.instance;
      const r = await fetch(`${evoUrl}/instance/connect/${name}`, {
        method: "GET",
        headers: { apikey: evoKey },
      });
      const data = await r.json();
      if (!r.ok) return json({ error: data?.message || "Erro ao gerar QR" }, r.status);
      return json({ base64: data?.base64, qrcode: data, ...data });
    }

    // Get status
    if (action === "status") {
      const name = instanceName || body.instance;
      const r = await fetch(`${evoUrl}/instance/connectionState/${name}`, {
        method: "GET",
        headers: { apikey: evoKey },
      });
      const data = await r.json();
      if (!r.ok) return json({ state: "not_found", instance: name });
      const state = data?.instance?.state || data?.state || "unknown";
      return json({ state, instance: name });
    }

    // Delete instance
    if (action === "delete") {
      const name = instanceName || body.instance;
      const r = await fetch(`${evoUrl}/instance/delete/${name}`, {
        method: "DELETE",
        headers: { apikey: evoKey },
      });
      const data = await r.json().catch(() => ({}));
      return json({ ok: r.ok, ...data });
    }

    // List groups
    if (action === "groups") {
      const name = instanceName || body.instance;
      const r = await fetch(`${evoUrl}/group/fetchAllGroups/${name}?getParticipants=false`, {
        method: "GET",
        headers: { apikey: evoKey },
      });
      const data = await r.json();
      if (!r.ok) return json({ groups: [], empty_reason: data?.message || "Erro ao listar grupos" });
      const groups = (Array.isArray(data) ? data : data?.groups || []).map((g: any) => ({
        jid: g.id || g.jid,
        name: g.subject || g.name,
      }));
      return json({ groups });
    }

    // Pairing code
    if (action === "pairing") {
      const name = instanceName || body.instance;
      const phone = body.phone;
      const r = await fetch(`${evoUrl}/instance/connect/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: evoKey },
        body: JSON.stringify({ number: phone }),
      });
      const data = await r.json();
      if (!r.ok) return json({ error: data?.message || "Erro ao gerar código" }, r.status);
      return json({ pairingCode: data?.pairingCode || data?.code, ...data });
    }

    // Envio generico (follow-up manual e outros): phone + text
    if (action === "send") {
      const name = instanceName || body.instance;
      const phone = body.phone;
      const text = body.text;
      if (!name || !phone || !text) return json({ error: "instanceName, phone e text são obrigatórios" }, 400);
      const r = await fetch(`${evoUrl}/message/sendText/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: evoKey },
        body: JSON.stringify({ number: phone, text }),
      });
      const data = await r.json().catch(() => ({}));
      return json({ ok: r.ok, response: data }, r.ok ? 200 : 502);
    }

    if (action === "test_send") {
      const name = instanceName || body.instance;
      const phone = body.phone;
      const r = await fetch(`${evoUrl}/message/sendText/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: evoKey },
        body: JSON.stringify({ number: phone, text: "Mensagem de teste do LeadsProspect ✅" }),
      });
      const data = await r.json();
      return json({ ok: r.ok, response: data });
    }

    // List instances
    if (action === "list") {
          // Filtra por usuário: só mostra chips vinculados ao usuário no DB
          const { data: userInstances } = await admin
            .from("whatsapp_instances")
            .select("instance_name")
            .eq("user_id", user.id);
          const allowedNames = new Set((userInstances ?? []).map((r: any) => r.instance_name));

          const r = await fetch(`${evoUrl}/instance/fetchInstances`, {
            method: "GET",
            headers: { apikey: evoKey },
          });
          const data = await r.json();
          if (!r.ok) return json({ instances: [] });
          const instances = (Array.isArray(data) ? data : [])
            .map((inst: any) => ({
              id: inst.instance?.instanceName || inst.name,
              instance_name: inst.instance?.instanceName || inst.name,
              status: inst.instance?.state || inst.state || "unknown",
              active: true,
              paused: false,
              daily_limit: 20,
              last_used_at: null,
            }))
            .filter((inst: any) => allowedNames.has(inst.instance_name));
          // Espelha o status real do Evolution no DB (o qualification-worker
          // decide pela disponibilidade lendo o DB, não o Evolution).
          for (const inst of instances) {
            await admin.from("whatsapp_instances")
              .update({ status: inst.status })
              .eq("user_id", user.id)
              .eq("instance_name", inst.instance_name);
          }
          return json({ instances });
        }

    // Auto reconnect
    if (action === "auto_reconnect") {
      const name = instanceName || body.instance;
      const r = await fetch(`${evoUrl}/instance/connect/${name}`, {
        method: "GET",
        headers: { apikey: evoKey },
      });
      const data = await r.json();
      return json({ state: data?.instance?.state || data?.state || "unknown", needsQr: !data?.base64 && !data?.qrcode });
    }

    // Update (pause/resume/limit) - store in DB
    if (action === "update") {
      // Pausar/retomar (e outros ajustes) ficam no nosso banco — o Evolution
      // não tem pause/resume por instância. O qualification-worker usa esses
      // campos para decidir se responde pelo chip.
      const id = body.whatsappInstanceId;
      if (!id) return json({ error: "whatsappInstanceId obrigatório" }, 400);
      const patch: any = {};
      if (typeof body.paused === "boolean") patch.paused = body.paused;
      if (typeof body.active === "boolean") patch.active = body.active;
      if (typeof body.daily_limit === "number") patch.daily_limit = body.daily_limit;
      if (typeof body.status === "string") patch.status = body.status;
      if (Object.keys(patch).length === 0) return json({ error: "nada para atualizar" }, 400);
      const { error } = await admin.from("whatsapp_instances")
        .update(patch).eq("id", id).eq("user_id", user.id);
      if (error) return json({ error: error.message }, 500);
      console.log(`[evolution-manager] chip ${id} atualizado:`, JSON.stringify(patch));
      return json({ ok: true, updated: patch });
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (e: any) {
    return json({ error: e?.message || "Erro interno" }, 500);
  }
});
