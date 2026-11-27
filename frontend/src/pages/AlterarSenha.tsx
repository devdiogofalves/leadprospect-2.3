import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { traduzirErroAuth } from "@/lib/authErrors";

export default function AlterarSenha() {
  const [nova, setNova] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [busy, setBusy] = useState(false);
  const [manterLogado, setManterLogado] = useState(true);
  const navigate = useNavigate();

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nova.length < 6) {
      toast({ title: "Senha muito curta", description: "Use pelo menos 6 caracteres.", variant: "destructive" });
      return;
    }
    if (nova !== confirmar) {
      toast({ title: "Senhas diferentes", description: "A confirmação não confere com a nova senha.", variant: "destructive" });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: nova });
    setBusy(false);
    if (error) {
      toast({ title: "Erro ao alterar senha", description: traduzirErroAuth(error.message), variant: "destructive" });
      return;
    }
    setNova(""); setConfirmar("");
    toast({
      title: "Senha alterada!",
      description: manterLogado ? "Sua nova senha já está ativa e você continua logado." : "Faça login novamente com a nova senha.",
    });
    if (!manterLogado) {
      await supabase.auth.signOut();
      navigate("/auth");
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      <Card className="glass">
        <CardHeader className="space-y-2">
          <div className="p-2 rounded-lg bg-primary/20 w-fit">
            <KeyRound className="h-5 w-5 text-primary" />
          </div>
          <CardTitle>Alterar senha</CardTitle>
          <CardDescription>
            Atualize a senha do seu acesso. Use pelo menos 6 caracteres.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handle} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nova-senha">Nova senha</Label>
              <Input
                id="nova-senha"
                type="password"
                autoComplete="new-password"
                placeholder="Digite a nova senha"
                value={nova}
                onChange={(e) => setNova(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmar-senha">Confirmar nova senha</Label>
              <Input
                id="confirmar-senha"
                type="password"
                autoComplete="new-password"
                placeholder="Repita a nova senha"
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
              />
            </div>
            <label htmlFor="manter-logado" className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
              <Checkbox
                id="manter-logado"
                checked={manterLogado}
                onCheckedChange={(v) => setManterLogado(v === true)}
              />
              Manter logado após alterar a senha
            </label>
            <Button type="submit" disabled={busy || !nova || !confirmar}>
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <KeyRound className="h-4 w-4 mr-2" />}
              {busy ? "Salvando..." : "Salvar nova senha"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
