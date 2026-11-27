import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

function renderComLinks(texto: string) {
  return texto.split(/(https?:\/\/[^\s]+)/g).map((parte, i) =>
    /^https?:\/\//.test(parte) ? (
      <a key={i} href={parte} target="_blank" rel="noreferrer" className="underline text-primary hover:opacity-80">
        Suporte →
      </a>
    ) : (
      parte
    )
  );
}

type Msg = { role: "user" | "assistant"; content: string };

export default function AjudaChat() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "Olá! Sou o ajudante do LeadsProspect. Posso te explicar como usar cada tela, o que fazer antes de disparar e o que pode dar errado se algo faltar. Como posso ajudar?",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, open]);

  const enviar = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const pergunta = input.trim();
    if (!pergunta || busy) return;
    setInput("");
    setMsgs((m) => [...m, { role: "user", content: pergunta }]);
    setBusy(true);
    try {
      const historico = msgs.slice(-6).map((m) => ({ role: m.role, content: m.content }));
      const { data, error } = await supabase.functions.invoke("ajuda-chat", {
        body: { pergunta, historico },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setMsgs((m) => [...m, { role: "assistant", content: String(data.resposta ?? "Não consegui responder.") }]);
    } catch (err: any) {
      setMsgs((m) => [
        ...m,
        { role: "assistant", content: "Ops, não consegui responder agora. Tente de novo ou use o Suporte." },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!open && (
        <Button
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-50 h-12 w-12 rounded-full shadow-lg"
          title="Precisa de ajuda?"
        >
          <MessageCircle className="h-5 w-5" />
        </Button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-50 flex h-[520px] max-h-[80vh] w-[360px] max-w-[calc(100vw-24px)] flex-col rounded-2xl border border-primary/30 bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b border-primary/20 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-primary/20 p-1.5">
                <Sparkles className="h-4 w-4 text-primary" />
              </span>
              <div>
                <p className="text-sm font-semibold">Ajuda LeadsProspect</p>
                <p className="text-[11px] text-muted-foreground">Tire dúvidas sobre o sistema</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {msgs.map((m, i) => (
              <div
                key={i}
                className={`max-w-[88%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "ml-auto bg-primary text-primary-foreground"
                    : "bg-muted text-foreground"
                }`}
              >
                {renderComLinks(m.content)}
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> pensando...
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={enviar} className="flex gap-2 border-t border-primary/20 p-3">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ex: como enriqueço um lead?"
              className="text-sm"
              disabled={busy}
            />
            <Button type="submit" size="sm" disabled={busy || !input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
