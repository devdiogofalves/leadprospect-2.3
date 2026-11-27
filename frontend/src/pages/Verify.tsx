import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { traduzirErroAuth } from "@/lib/authErrors";

// Página do link mágico (/verify?token=...&type=magiclink&redirect_to=...)
// usado pelo "Acessar como usuário" do /admin e pelos links de e-mail.
export default function Verify() {
  const [msg, setMsg] = useState("Conectando...");

  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(window.location.search);
      const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const token = q.get("token") || h.get("token");
      const type = (q.get("type") || h.get("type") || "magiclink") as any;
      const redirectTo = q.get("redirect_to") || h.get("redirect_to") || "/";

      if (!token) {
        setMsg("Link inválido ou expirado. Solicite um novo acesso.");
        return;
      }
      try {
        const { error } = await supabase.auth.verifyOtp({ token_hash: token, type });
        if (error) {
          setMsg("Erro ao validar: " + traduzirErroAuth(error.message));
          return;
        }
        window.location.replace(redirectTo);
      } catch (e: any) {
        setMsg("Erro ao validar: " + traduzirErroAuth(e?.message));
      }
    })();
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">{msg}</p>
      </div>
    </div>
  );
}
