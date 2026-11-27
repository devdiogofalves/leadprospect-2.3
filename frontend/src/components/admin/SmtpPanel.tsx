import { useEffect, useState } from "react";
import { Loader2, Save, Mail } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

export function SmtpPanel() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    host: "", port: 587, username: "", password: "",
    sender_name: "LeadsProspect", from_email: "", admin_email: "",
  });

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("admin-manage-client", {
      body: { action: "get_smtp" },
    });
    if (!error && data?.smtp) {
      const s = data.smtp;
      setForm({
        host: s.host ?? "",
        port: s.port ?? 587,
        username: s.username ?? "",
        password: "", // nunca retorna a senha
        sender_name: s.sender_name ?? "LeadsProspect",
        from_email: s.from_email ?? "",
        admin_email: s.admin_email ?? "",
      });
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!form.host.trim()) return toast({ title: "Host obrigatório", variant: "destructive" });
    setSaving(true);
    const { data, error } = await supabase.functions.invoke("admin-manage-client", {
      body: { action: "save_smtp", ...form },
    });
    setSaving(false);
    if (error) return toast({ title: "Erro", description: error.message, variant: "destructive" });
    if (data?.error) return toast({ title: "Erro", description: data.error, variant: "destructive" });
    toast({
      title: "✅ SMTP salvo",
      description: "A configuração é aplicada automaticamente (pode levar até 1 minuto e reinicia o serviço de auth).",
    });
    await load();
  };

  if (loading) return <div className="flex items-center justify-center p-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="h-4 w-4 text-primary" /> E-mail (SMTP) — Recuperação de senha e boas-vindas
          </CardTitle>
          <CardDescription>
            Usado pelo “Esqueci minha senha” e pelos e-mails transacionais. Aplicado automaticamente (reinicia o serviço de auth).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Host SMTP</Label>
              <Input placeholder="smtp.gmail.com" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Porta</Label>
              <Input type="number" value={form.port} onChange={(e) => setForm({ ...form, port: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label>Usuário (e-mail)</Label>
              <Input placeholder="voce@dominio.com" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Senha / App password</Label>
              <Input type="password" placeholder="Deixe em branco para manter" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Nome do remetente</Label>
              <Input value={form.sender_name} onChange={(e) => setForm({ ...form, sender_name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>E-mail do remetente (from)</Label>
              <Input placeholder="nao-responder@dominio.com" value={form.from_email} onChange={(e) => setForm({ ...form, from_email: e.target.value })} />
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label>E-mail admin (cópia/alertas)</Label>
              <Input value={form.admin_email} onChange={(e) => setForm({ ...form, admin_email: e.target.value })} />
            </div>
          </div>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
            Salvar SMTP
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
