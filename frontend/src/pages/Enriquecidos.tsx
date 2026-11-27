import { useState } from "react";
import { Gem, Building2, Linkedin as LinkedinIcon, Instagram as InstagramIcon, MessageCircle, FileCheck, Sparkles, Loader2, Mail } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLeadsEnriquecidos } from "@/hooks/useLeadsEnriquecidos";
import { LeadsEnriquecidosTable } from "@/components/LeadsEnriquecidosTable";
import { StatsCard } from "@/components/StatsCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export default function Enriquecidos() {
  const { enriquecidos, isLoading } = useLeadsEnriquecidos();
  const qc = useQueryClient();
  const [autoRunning, setAutoRunning] = useState(false);

  const rodarAutoEnriquecer = async () => {
    setAutoRunning(true);
    try {
      const { data, error } = await supabase.functions.invoke("auto-enriquecer", { body: {} });
      if (error) throw error;
      const total = data?.total ?? 0;
      const ok = (data?.results ?? []).filter((r: any) => r.email || r.telefone).length;
      if (total === 0) {
        toast.info("Nenhuma empresa com CNPJ pendente de enriquecimento.");
      } else {
        toast.success(`Enriquecimento automático: ${ok} de ${total} empresas atualizadas (e-mail/WhatsApp).`);
      }
      qc.invalidateQueries({ queryKey: ["empresas_enriquecidas"] });
      qc.invalidateQueries({ queryKey: ["leads_enriquecidos"] });
    } catch (e: any) {
      toast.error("Erro no enriquecimento automático: " + (e?.message ?? "tente novamente"));
    } finally {
      setAutoRunning(false);
    }
  };

  const total = enriquecidos.length;
  const comCnpj = enriquecidos.filter((l) => l.channels.cnpj).length;
  const comLinkedin = enriquecidos.filter((l) => l.channels.linkedin).length;
  const comInstagram = enriquecidos.filter((l) => l.channels.instagram).length;
  const comEmail = enriquecidos.filter((l) => l.emailEmpresa || l.linkedinEmail).length;
  const whatsvalidos = enriquecidos.filter((l) => l.whatsappOk === true).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-primary/20">
          <Gem className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads Enriquecidos</h1>
          <p className="text-sm text-muted-foreground">
            Visão 360° cruzando Maps + CNPJ + LinkedIn + Instagram + DadosBooster.
          </p>
        </div>
        <div className="ml-auto">
          <Button onClick={rodarAutoEnriquecer} disabled={autoRunning} size="sm" title="Consulta o DadosBooster (CNPJ) e preenche e-mail/WhatsApp automaticamente">
            {autoRunning ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
            {autoRunning ? "Enriquecendo..." : "Enriquecer automaticamente"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatsCard title="Total" value={total} subtitle="empresas" icon={Building2} variant="default" delay={0} />
        <StatsCard title="E-mails" value={comEmail} subtitle="localizados" icon={Mail} variant="primary" delay={50} />
        <StatsCard title="WhatsApp" value={whatsvalidos} subtitle="válidos" icon={MessageCircle} variant="accent" delay={100} />
        <StatsCard title="Com CNPJ" value={comCnpj} subtitle="validados" icon={FileCheck} variant="warning" delay={150} />
        <StatsCard title="LinkedIn" value={comLinkedin} subtitle="com perfil" icon={LinkedinIcon} variant="primary" delay={200} />
        <StatsCard title="Instagram" value={comInstagram} subtitle="com perfil" icon={InstagramIcon} variant="accent" delay={250} />
      </div>

      <LeadsEnriquecidosTable leads={enriquecidos} isLoading={isLoading} />
    </div>
  );
}