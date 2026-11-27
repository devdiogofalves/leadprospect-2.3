import { useState } from "react";
import { Link } from "react-router-dom";
import { UserPlus, Loader2, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

export default function Cadastro() {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("cadastro-publico", {
        body: { nome, email, telefone },
      });
      if (error || data?.error) {
        const msg = data?.error || (error as any)?.message;
        throw new Error(
          String(msg).includes("non-2xx")
            ? "Não foi possível cadastrar. Verifique os dados e tente novamente."
            : String(msg),
        );
      }
      setOk(true);
    } catch (err: any) {
      toast({ title: "Não foi possível cadastrar", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (ok) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="glass w-full max-w-md text-center">
          <CardHeader className="space-y-3">
            <div className="mx-auto rounded-full bg-primary/20 p-3 w-fit">
              <CheckCircle2 className="h-7 w-7 text-primary" />
            </div>
            <CardTitle>Cadastro recebido!</CardTitle>
            <CardDescription>
              Enviamos um e-mail para <strong>{email}</strong> com o link para você criar sua senha e acessar a plataforma.
              Se não aparecer, confira a caixa de spam.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" className="w-full">
              <Link to="/auth"><ArrowLeft className="h-4 w-4 mr-2" /> Voltar para o login</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="glass w-full max-w-md">
        <CardHeader className="space-y-2">
          <div className="p-2 rounded-lg bg-primary/20 w-fit">
            <UserPlus className="h-5 w-5 text-primary" />
          </div>
          <CardTitle>Criar conta</CardTitle>
          <CardDescription>
            Preencha seus dados. Você receberá um e-mail com o link para definir sua senha.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handle} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome completo</Label>
              <Input id="nome" placeholder="Seu nome" value={nome} onChange={(e) => setNome(e.target.value)} required minLength={3} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" placeholder="voce@empresa.com.br" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="telefone">Telefone WhatsApp</Label>
              <Input id="telefone" placeholder="(51) 9 9999-9999" value={telefone} onChange={(e) => setTelefone(e.target.value)} required />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UserPlus className="h-4 w-4 mr-2" />}
              {busy ? "Enviando..." : "Cadastrar"}
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link to="/auth"><ArrowLeft className="h-4 w-4 mr-2" /> Já tenho conta</Link>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
