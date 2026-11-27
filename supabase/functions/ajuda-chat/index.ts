// ajuda-chat — chatbot de ajuda do LeadsProspect (SEM IA).
// Respostas prontas escolhidas por palavras-chave. Linguagem simples, para o usuário.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Regra = { chaves: string[]; resposta: string };

const REGRAS: Regra[] = [
  { chaves: ["oi", "ola", "bom dia", "boa tarde", "boa noite", "ajuda", "menu", "o que voce faz"],
    resposta: "Ola! Eu sou o ajudante do LeadsProspect e estou aqui para te guiar no dia a dia. Posso explicar com calma cada parte do sistema:\n\n1. **Encontrar leads** — Google Maps, Instagram, Grupos de WhatsApp, LinkedIn, CNPJ e DadosBooster.\n2. **Enriquecer** — preencher CNPJ, socios, e-mail e confirmar WhatsApp com dados reais.\n3. **Disparar** — enviar mensagens humanizadas no WhatsApp, e-mail, Instagram DM ou Telegram.\n4. **Acompanhar** — Inbox Unificado, Follow-ups e Pipeline CRM.\n5. **Configurar** — chips, chaves de IA, briefing e prompt para a IA nao falar generico.\n6. **Resolver problemas** — erros mais comuns e o que fazer em cada caso.\n\nComo quer comecar? Pode me perguntar, por exemplo: 'como eu disparo?', 'como enriqueço um lead?' ou 'por que nao envia?'." },

  { chaves: ["disparar", "disparo", "enviar mensagem", "enviar", "campanha", "humanizado", "fila", "mensagem"],
    resposta: "Para disparar mensagens no WhatsApp, va em **Disparo Humanizado** e siga esta ordem:\n\n1. **Confira o chip** — pelo menos um numero precisa estar conectado e online em Configuracoes → WhatsApp. Se estiver pausado, clique em Retomar chip.\n2. **Confira a IA** — precisa de chave OpenAI ou Gemini em Configuracoes → APIs. Sem isso a mensagem nao e gerada direito.\n3. **Escolha os leads** — marque contatos que tenham telefone de celular valido. Se o numero for fixo ou nao for WhatsApp, o envio falha.\n4. **Veja a previa** — clique em Visualizar para conferir o que vai ser dito antes de enfileirar.\n5. **Ajuste o anti-ban** — delay entre 10 e 30 minutos, janela comercial das 9h as 18h e limite diario. Isso protege seu chip de bloqueio.\n6. **Envie** — as mensagens entram na fila e sao enviadas uma por vez, no ritmo configurado.\n\n**O que acontece se faltar algo:** sem chip conectado nada sai; sem chave de IA as mensagens ficam genericas ou o disparo falha; sem telefone valido o lead e pulado; se a fila estiver pausada, nada e processado ate despausar.\n\nSe quiser campanhas em grupo, use **DisparoBooster** — a logica e a mesma, mas pensada para campanhas inteiras." },

  { chaves: ["chip", "conectar whatsapp", "whatsapp", "qr", "desconectado", "pausado", "retomar"],
    resposta: "Os chips sao os seus numeros de WhatsApp conectados ao sistema. Eles ficam em **Configuracoes → WhatsApp**.\n\n**Para conectar:** abra a tela, clique para adicionar numero e escaneie o QR Code com o WhatsApp do celular. Espere o status ficar online.\n\n**Se aparecer conectado mas pausado:** o numero existe, mas foi colocado em pausa para disparo. Abra o **Disparo Humanizado** e clique em **Retomar chip**. A fila volta a andar.\n\n**Se estiver offline:** o celular saiu ou a conexao caiu. Reconecte e escaneie o QR novamente.\n\n**Dica importante:** use um chip para disparo e outro para atendimento, se possivel. Assim as mensagens automaticas nao atrapalham quemesta conversando com um cliente.\n\n**Se faltar chip online, nenhuma mensagem sai da fila** — o sistema fica esperando." },

  { chaves: ["enriquec", "cnpj", "socio", "dados reais", "receita", "telefone do lead"],
    resposta: "Enriquecer e transformar um nome de empresa em dados completos e confiaveis. Va em **Leads Enriquecidos**:\n\n1. Localize o lead na lista.\n2. Clique no botao **Enriquecer** daquela linha.\n3. O sistema busca o **CNPJ pelo nome da empresa** na base da Receita Federal.\n4. Com o CNPJ ele preenche **razao social e socios**.\n5. Depois procura **e-mail e telefone** e confirma se o numero e realmente **WhatsApp**.\n6. As informacoes aparecem na mesma tela, prontas para o disparo.\n\n**Como ler o resultado:**\n- **Confirmado** — o numero existe no WhatsApp e pode entrar na fila.\n- **Nao e WhatsApp** — e telefone fixo ou nao tem conta; nao tente disparar.\n- **—** — ainda nao foi verificado.\n\n**Regra do sistema:** se nao encontrar o CNPJ, o campo fica **em branco**. Nada e inventado. Isso existe para voce nunca falar com um contato falso ou errado.\n\n**Se o enriquecimento nao trouxer e-mail/celular:** pode ser porque a empresa nao tem esses dados publicos. Nesse caso, use **DadosBooster** para buscar o celular do socio." },

  { chaves: ["whatsapp confirmado", "nao e whatsapp", "numero de whatsapp", "validar whatsapp"],
    resposta: "A coluna **WhatsApp** em Leads Enriquecidos mostra tres estados:\n\n- **Confirmado** — o numero foi verificado e existe no WhatsApp. Pode entrar na fila de disparo normalmente.\n- **Nao e WhatsApp** — o numero e fixo, ou nao tem conta no app. Enviar mensagem aqui vai falhar e ainda desgasta o chip.\n- **—** — ainda nao foi checado. Clique em **Enriquecer** para verificar.\n\n**Por que isso importa:** disparar para numero invalido gera falha na fila, gasta tentativa do chip e pode ate prejudicar sua reputacao de envio. Por isso o sistema separa e mostra o numero confirmado.\n\n**Se o numero estivererrado:** enriqueça de novo. Se continuar sem WhatsApp, use o e-mail da empresa ou outro contato." },

  { chaves: ["erro", "nao funciona", "travou", "parou", "falhou", "deu erro"],
    resposta: "Quando algo nao funciona, quase sempre e uma destas causas. Va conferindo nesta ordem:\n\n1. **Chip de WhatsApp** — esta conectado e online? Em Configuracoes → WhatsApp. Se estiver pausado, retome.\n2. **Fila pausada** — em Disparo Humanizado, confira se o disparo nao esta pausado.\n3. **Chave de IA** — sem OpenAI ou Gemini o sistema nao consegue gerar mensagens. Em Configuracoes → APIs.\n4. **Telefone do lead** — tem celular valido com DDI? Numero fixo ou incompleto nao entra.\n5. **Numero sem WhatsApp** — se aparece 'Nao e WhatsApp', use outro contato.\n6. **Briefing vazio** — a IA responde generico. Preencha em Treinar IA.\n7. **Grupo de handoff** — se o lead pede humano e o time nao e avisado, configure o grupo.\n\n**Se ainda nao resolver:** abra o Suporte em https://prospecta.contatte.com.br/suporte e mande um print da tela com a mensagem de erro. Inclua o que voce estava fazendo — isso acelera muito o atendimento." },

  { chaves: ["senha", "login", "entrar", "acesso", "esqueci", "recuperar", "alterar senha"],
    resposta: "**Para entrar:** acesse a pagina de login, informe seu e-mail e senha. Se esqueceu a senha, clique em **Esqueci minha senha**, digite o e-mail cadastrado e siga as instrucoes que chegam por e-mail.\n\n**Para trocar a senha estando logado:** va no menu **Conta → Alterar senha**.\n1. Digite a nova senha (pelo menos 6 caracteres).\n2. Repita para confirmar.\n3. Escolha **Manter logado** se quiser continuar usando sem sair, ou desmarque se quiser entrar de novo com a nova senha.\n4. Clique em Salvar.\n\n**Dica:** depois de trocar a senha, se outros dispositivos estiverem logados, vale deslogar e entrar novamente para evitar confusao." },

  { chaves: ["treinar", "briefing", "prompt", "assistente", "aprendizado", "generica"],
    resposta: "A IA so fica boa quando ela conhece o seu negocio. Existem tres lugares para isso:\n\n1. **Assistente de Prospeccao** — conte o que voce vende, quem e o cliente ideal, ticket medio, diferenciais e o que ja tentou. A IA monta o plano de busca e abordagem.\n2. **Treinar IA / Briefing** — complete com ICP, segmentos, portes, gatilhos de compra, objecoes comuns e abordagem preferida.\n3. **Prompt Preview** — mostra exatamente o texto que a IA esta usando agora, antes de disparar ou atender. Confira sempre antes de uma campanha grande.\n\n**O que acontece se faltar:** sem briefing e sem prompt salvo, a IA cai no generico — perde a sua persona, nao cita o cliente ideal, nao usa SPIN e fala 'como uma IA'. O resultado e menos resposta e menos leads qualificados.\n\n**Dica:** depois de editar, peca uma previa e leia como se fosse o cliente. Se soar robó, ajuste o briefing." },

  { chaves: ["inbox", "conversa", "responder", "humano", "atendente", "handoff", "grupo"],
    resposta: "O **Inbox Unificado** e onde todas as respostas aparecem, juntas, vindas de todos os chips. Voce responde direto de la, em tempo real, sem precisar abrir cada WhatsApp.\n\n**Como funciona o atendimento automatico:** a IA conduz a conversa com perguntas consultivas (SPIN) e identifica quando o lead esta quente.\n\n**Quando o cliente pede humano** (ou reclama, ou tem urgencia real), o sistema:\n1. Para de responder automaticamente para nao 'atropelar' o atendimento.\n2. Muda o status da conversa para **handoff**.\n3. Envia um aviso para o **grupo de WhatsApp** configurado, com nome, telefone, link e a ultima mensagem.\n4. Manda para o lead: 'vou te conectar com uma pessoa do time, um instante'.\n\n**O que acontece se o grupo nao estiver configurado:** o aviso nao chega e ninguem do time fica sabendo que o cliente pediu ajuda — o lead fica esperando. Configure isso antes de comecar a disparar.\n\nVoce tambem pode excluir conversas antigas pelo painel administrativo, se precisar limpar a caixa." },

  { chaves: ["follow-up", "acompanhar", "nao respondeu", "d+7", "d+14", "d+21"],
    resposta: "A tela **Follow-ups** cuida de quem nao respondeu.\n\n**Como funciona:** o sistema separa os leads em quatro estagios:\n- **Aguardando** — ainda no prazo da primeira resposta.\n- **Follow-up 1 (D+7)** — 7 dias sem resposta: hora de um contato gentil.\n- **Follow-up 2 (D+14)** — 14 dias: segunda tentativa.\n- **Encerramento (D+21)** — 21 dias: ultima mensagem antes de encerrar.\n\n**Como usar:** filtre pelo estagio, escolha o lead e entre em contato no dia certo. Nao pule direto para o encerramento — uma mensagem bem colocada no D+7 recupera muito contato.\n\n**Se aparecer 'Tudo em dia!'**, e porque nao ha ninguem pendente. Isso e bom sinal, nao erro." },

  { chaves: ["automacao", "automatico", "rodar sozinho", "ciclo", "frequencia"],
    resposta: "A **Prospeccao Automatica** deixa o sistema trabalhando sem você ficar clicando.\n\n**O que configurar:**\n1. **Frequencia** — de quantas em quantas horas o ciclo roda (por exemplo, 24 horas).\n2. **Maximo de leads por rodada** — para nao sobrecarregar.\n3. **Nichos e regioes** — o que buscar e onde (ex.: clinicas em Porto Alegre).\n4. **Canais** — WhatsApp, e-mail, Instagram DM, Telegram e cadencia LinkedIn.\n\n**O que acontece em cada rodada:** o sistema varre as fontes, enriquece os leads encontrados e coloca os bons na fila de disparo.\n\n**Cuidados que evitam erro:** sem chip conectado nada dispara no WhatsApp; sem Unipile a trilha do LinkedIn para; sem DadosBooster o socio fica sem celular e o lead pode ser pulado; sem chave de IA as mensagens ficam genericas.\n\nAcompanhe a ultima execucao e o resumo na propria tela." },

  { chaves: ["maps", "google maps", "buscar empresa", "nicho", "regiao", "cidade"],
    resposta: "A busca do **Google Maps** encontra empresas locais pelo que elas fazem e onde estao.\n\n**Como usar:**\n1. Va em **Google Maps** no menu Prospeccao.\n2. Digite o nicho (ex.: clinica odontologica, pet shop, advocacia).\n3. Escolha a cidade/regiao.\n4. Revise a lista: nome, endereco, telefone e avaliacao.\n5. Envie os leads para **Meus Leads** e depois enriqueça.\n\n**Dica:** Nichos muito amplos ('empresas') trazem muito ruido. Seja especifico — 'clinica de estetica em Curitiba' da resultado melhor que 'clinica'.\n\n**Se voltar vazio:** o nicho pode nao existir na regiao, ou a cota da consulta ao Google acabou. Troque o termo ou aguarde a renovacao.\n\n**Se faltar a chave de consulta** configurada, a busca nao retorna nada." },

  { chaves: ["instagram", "seguidores", "hashtag", "dm"],
    resposta: "O **Instagram** tem duas partes: encontrar pessoas e enviar mensagens.\n\n**Para encontrar:** em Busca Instagram voce escolhe um perfil e pega seguidores, engajadores ou curtidores. Tambem da para buscar por hashtag. Tudo cai em Meus Leads.\n\n**Para enviar:** use **Instagram DM**. Precisa de conta Instagram conectada pelo Unipile e do @username do lead.\n\n**Cuidados:**\n- Hashtags e curtidores usam um servico pago por execucao — so rode quando realmente precisar.\n- Use delay de 45 segundos ou mais para nao bater o limite do Instagram.\n- Se o lead nao tiver @username, o envio nao vai. Nesse caso prefira WhatsApp ou e-mail.\n\n**Se aparecer 'endpoint nao disponivel'**, e porque o Instagram nao libera esse dado por API oficial — nao e erro seu." },

  { chaves: ["linkedin", "vaga", "job", "catho", "infojobs"],
    resposta: "O **LinkedIn** e usado para encontrar tomadores de decisao (socio, gerente, diretor).\n\n**Busca LinkedIn:** escolha os termos de busca e a regiao. Os perfis encontrados viram leads.\n\n**LinkedIn DM:** envia mensagens na cadencia automatica: dia 0, depois +7, +14 e +21. Respeita limite diario e horario comercial.\n\n**Vagas (Catho/Infojobs):** tambem da para encontrar empresas com vagas abertas — uteis como sinal de que estao crescendo.\n\n**O que precisa:** conta LinkedIn conectada pelo Unipile (chave, DSN e conta).\n\n**O que acontece se faltar:** sem Unipile a busca nao retorna perfis, e o envio automatico para — so da para copiar a mensagem e enviar manualmente. As cadencias D+0/+7/+14/+21 tambem nao andam." },

  { chaves: ["e-mail", "email", "gmail", "outlook"],
    resposta: "O **Disparo por E-mail** envia mensagens consultivas saindo da SUA conta Gmail ou Outlook, nao de um servidor generico. Isso melhora muito a entregabilidade.\n\n**Como usar:**\n1. Conecte sua conta de e-mail em Configuracoes → Canais.\n2. Va em Disparo por E-mail.\n3. Selecione leads que tenham e-mail cadastrado.\n4. Veja a previa da mensagem gerada para cada um.\n5. Envie em sequencia humanizada.\n\n**O que precisa:** conta de e-mail conectada e e-mail do lead.\n\n**O que acontece se faltar:** sem conta conectada nao ha como enviar; sem e-mail no lead, ele e ignorado. Se o e-mail do lead estiver errado, a mensagem volta — confira os dados antes.\n\n**Dica:** nao dispare para muitos e-mails de uma vez. Vá aos poucos para nao cair em spam." },

  { chaves: ["telegram", "grupo telegram"],
    resposta: "O **Telegram** envia mensagens diretas pela sua conta pessoal — sem bot.\n\n**Para usar:**\n1. Conecte sua conta via QR Code em Configuracoes → Canais.\n2. Va em Disparo Telegram.\n3. Adicione destinatarios: @username ou telefone com DDI (+55...).\n4. Se quiser, use **Grupos e Canais** para listar seus grupos e importar membros.\n\n**O que precisa:** conta conectada e destinatario valido.\n\n**O que acontece se faltar:** sem conta conectada nada envia; se o username estiver errado, a mensagem nao chega. Confira sempre o @ antes de enviar." },

  { chaves: ["metrica", "saude", "relatorio", "desempenho", "taxa"],
    resposta: "**Metricas** mostra o desempenho real dos seus envios: quantas mensagens foram entregues e quantas foram lidas, por chip e por canal, nos ultimos 7, 30 ou 90 dias.\n\n**Como usar:** se um chip tem taxa de entrega baixa, pode estar com problema de conexao ou reputacao. Troque ou recarregue esse numero.\n\n**Saude do Sistema** e um checklist: cada item verde esta certo. Se aparecer um ponto critico, ele diz exatamente o que falta — chave de IA, chip desconectado, briefing vazio, grupo de handoff sem configurar e assim por diante.\n\n**Regra pratica:** nao faca campanha grande com pontos criticos vermelhos. Resolva primeiro os itens da Saude." },

  { chaves: ["pausa", "pausado", "despausar", "retomar fila"],
    resposta: "Pausar e suspender os disparos temporariamente.\n\n**Se o DISPARO estiver pausado:** a fila nao processa mensagem nenhuma. Va em **Disparo Humanizado** e clique para retomar/despausar.\n\n**Se o CHIP estiver pausado:** o numero existe e esta conectado, mas foi marcado como 'nao disparar'. Clique em **Retomar chip** na mesma tela.\n\n**Por que isso acontece:** as pausas existem para proteger o chip quando voce vai usar o numero para atendimento manual, ou quando precisa interromper uma campanha.\n\n**Se esqueceu que pausou**, vai parecer que 'o sistema parou'. Confira sempre os dois estados antes de achar que e erro." },

  { chaves: ["pipeline", "crm", "card", "etapa", "vender", "fechar"],
    resposta: "O **Pipeline CRM** organiza seus prospects em cards, como um quadro de vendas.\n\n**Como funciona:** cada lead vira um card. Voce define o valor estimado e move o card entre as etapas conforme a conversa avanca.\n\n**Como usar no dia a dia:**\n1. Importe contatos ou crie um card novo.\n2. Preencha nome, empresa e valor estimado.\n3. Mova o card quando o lead responder, quando qualificar e quando fechar.\n4. Use o valor estimado para prever quanto pode entrar.\n\n**Por que importa:** sem isso, quem esta quente se perde no meio de tanta conversa. O quadro mostra exatamente em que pe esta cada negocio.\n\nVoce tambem pode importar contatos de outras telas direto para o pipeline." },

  { chaves: ["suporte", "falar com atendente", "atendimento"],
    resposta: "Se você nao achou a resposta aqui, o time pode ajudar.\n\n**Abra o Suporte:** https://prospecta.contatte.com.br/suporte\n\n**Para receber ajuda mais rapido, inclua:**\n1. O que voce estava tentando fazer.\n2. O que esperava que acontecesse.\n3. O que aconteceu de verdade.\n4. Um print da tela (se for erro, melhor ainda).\n\nVoce pode anexar imagens e PDFs no proprio chat de suporte. As mensagens aparecem em tempo real e, se pedir para falar com uma pessoa, o time e avisado no grupo.\n\n**Nao precisa ter medo de perguntar** — duvidas simples de configuracao sao as mais comuns e normalmente se resolvem rapido." },

  { chaves: ["plano", "preco", "pagamento"],
    resposta: "As informacoes de plano e pagamento ficam no painel da sua conta.\n\nPelo lado do usuario, o que muda e o que aparece liberado no seu menu: alguns modulos podem nao aparecer dependendo do plano contratado. Se um menu que voce esperava nao esta aparecendo, pode ser isso.\n\n**Se precisar de orientacao sobre seu plano, valores ou liberacao de modulo:** abra o Suporte em https://prospecta.contatte.com.br/suporte e fale com o time." },
];

const LINK_SUPORTE = "https://prospecta.contatte.com.br/suporte";
const FALLBACK =
  "Nao tenho essa resposta pronta ainda. Voce pode:\n1. Reformular a pergunta (ex.: 'como disparo?', 'como enriqueço?').\n2. Abrir o Suporte e falar com o time: " + LINK_SUPORTE + "\n\nSe for um erro, mande um print da tela — ajuda muito.";

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function responder(pergunta: string): string {
  const p = norm(pergunta);
  if (!p) return FALLBACK;
  let melhor: { n: number; resposta: string } | null = null;
  for (const r of REGRAS) {
    const n = r.chaves.filter((k) => {
      const key = norm(k);
      if (key.length <= 4) {
        // chaves curtas (oi, ola, dm...) exigem palavra inteira
        return new RegExp("(^|[^a-z0-9])" + key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)").test(p);
      }
      return p.includes(key);
    }).length;
    if (n > 0 && (!melhor || n > melhor.n)) melhor = { n, resposta: r.resposta };
  }
  return melhor?.resposta ?? FALLBACK;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, anon, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Unauthorized" }, 401);
    const body = await req.json().catch(() => ({}));
    const pergunta = String(body.pergunta ?? "").trim();
    if (!pergunta) return json({ error: "Digite sua pergunta" }, 400);
    return json({ resposta: responder(pergunta) });
  } catch (e: any) {
    return json({ error: String(e?.message ?? e) }, 500);
  }
});
