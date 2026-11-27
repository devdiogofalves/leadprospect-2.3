(function () {
  "use strict";
  var COR = { primary: "#00f0ff", secondary: "#7b2fff", green: "#00ff88", dark: "#050508" };
  var REGRAS = [
    { chaves: ["configurar prompt", "configura o prompt", "como configura o prompt", "prompt da ia", "como monta o prompt", "coloca as redes", "treinar ia", "briefing", "campos do site", "instagram e linkedin da empresa"], resposta: "**Como o prompt da IA e montado:**\n\nVoce **nao escreve prompt nenhum na mao**. E so informar sobre a sua empresa e o sistema monta sozinho:\n\n1. Conte **o que voce vende** e **quem e seu cliente ideal**.\n2. Informe o **ticket medio, diferenciais e o que ja tentou**.\n3. Coloque as **redes da empresa** — site, Instagram, LinkedIn e Google Meu Negocio. O sistema estuda essas fontes para entender o seu negocio.\n4. Com isso ele monta o prompt com a **sua forma de falar**, o jeito do seu cliente e as perguntas certas para descobrir a dor.\n5. Antes de comecar, da para conferir uma **previa** e ajustar se soar robotico.\n\n**Por que isso e importante:** sem essas informacoes a IA fala generico, sem citar sua empresa nem seus diferenciais. Com o briefing certo, ela parece parte do seu time." },
    { chaves: ["integra", "integracao", "gmail", "outlook", "instagram dm", "telegram", "linkedin", "google agenda"], resposta: "Alem do WhatsApp, a plataforma trabalha com outros canais:\n\n- **E-mail** — sai da sua conta Gmail/Outlook conectada;\n- **Instagram DM** — envia direct pelo seu perfil;\n- **Telegram** — pela sua conta pessoal;\n- **LinkedIn** — busca perfis e envia mensagens na cadencia certa;\n- **Google Agenda** — agenda reuniao quando o lead qualifica.\n\nVoce escolhe quais canais ligar conforme onde seus clientes estao." },
    { chaves: ["enriquecimento com dados reais", "como configura o enriquecimento", "configurar enriquecimento", "como enriquecer os leads", "enriquecer com dados reais"], resposta: "**Enriquecimento com Dados Reais** — o que o sistema faz por voce:\n\nVoce nao precisa procurar CNPJ, socio ou telefone. O sistema faz isso:\n1. Pega o nome da empresa encontrada.\n2. Busca o **CNPJ na Receita Federal**.\n3. Preenche **razao social e socios** com dados oficiais.\n4. Localiza **e-mail e telefone** e confirma se o numero e mesmo WhatsApp.\n5. So coloca na fila os numeros confirmados.\n\n**A regra de ouro:** se nao encontrar, deixa em branco. Nada e inventado — voce nunca vai falar com um contato falso por causa de dado errado.\n\nTudo isso acontece automaticamente; voce so acompanha o resultado." },
    { chaves: ["como configura o painel", "configurar painel", "painel e resultados", "como ve os resultados", "metricas", "relatorios"], resposta: "**Painel e Resultados** — o que voce acompanha:\n\nO sistema organiza tudo num painel simples, no computador ou no celular:\n1. Quantos leads foram encontrados e quantos ficaram com dados completos.\n2. Quantas mensagens chegaram e foram lidas.\n3. Quais conversas estao andando e quais viraram oportunidade.\n4. O desempenho de cada numero e canal.\n\n**Para que serve:** voce nao fica no escuro. Da para ver o que esta dando certo e onde ajustar, sem planilha paralela.\n\nO painel tambem funciona como aplicativo no celular — voce acompanha de onde estiver." },
    { chaves: ["como configura o inbox", "configurar inbox", "inbox multi whatsapp","inbox multi-whatsapp","multi-whatsapp", "como responder pelo inbox", "caixa unica"], resposta: "**Inbox Multi-WhatsApp** — como funciona para voce:\n\nMesmo que sua empresa tenha varios numeros de WhatsApp, todas as conversas aparecem **juntas num unico lugar**. Voce nao precisa ficar trocando de aparelho ou de app.\n\n1. As respostas chegam em tempo real.\n2. A IA conversa primeiro e identifica o interesse do lead.\n3. Quando o cliente pede para falar com uma pessoa, o sistema **para de responder sozinho** e avisa seu time.\n4. O lead recebe uma mensagem curta dizendo que alguem vai atende-lo.\n\n**O resultado:** nenhuma conversa se perde e seu time so entra quando realmente vale a pena." },
    { chaves: ["como configura o disparo", "configurar disparo", "disparo automatico", "como disparar", "configurar anti ban", "delays"], resposta: "**Disparo Automatico** — o que o sistema faz por voce:\n\nEle escreve e envia a primeira mensagem para cada lead, **um por vez**, como uma pessoa faria:\n\n1. Pausas de **10 a 30 minutos** entre um contato e outro.\n2. So envia em **horario comercial** (9h as 18h).\n3. Respeita limite diario e alterna entre numeros quando ha mais de um.\n4. Parte das mensagens sai como nota de voz, para parecer natural.\n5. A IA continua a conversa e so chama seu time quando o lead demonstra interesse.\n\n**Por que isso importa:** evita que o numero seja bloqueado e faz a mensagem chegar como se fosse de uma pessoa, nao de um robô de disparo em massa." },
    { chaves: ["como configura a captura", "configurar captura", "captura de leads b2b", "como buscar leads", "configurar maps"], resposta: "**Captura de Leads B2B** — como o sistema encontra clientes:\n\nEm vez da sua equipe garimpar empresa por empresa, voce define o perfil e o sistema procura:\n\n1. Voce diz **o que vende** e **onde quer atuar** (nicho e regiao).\n2. Ele varre **Google Maps, Instagram, LinkedIn e grupos de WhatsApp**.\n3. Encontra empresas com perfil parecido com o seu cliente ideal.\n4. Ja aproveita para puxar CNPJ, socios e contatos.\n5. Se quiser, deixa isso rodando todos os dias automaticamente.\n\n**Exemplo:** 'clinicas de estetica em Porto Alegre' — quanto mais especifico, melhor o resultado.\n\n**O ganho:** sua equipe para de perder tempo procurando e passa a falar com gente que tem chance real de comprar." },
    { chaves: ["oi", "ola", "bom dia", "boa tarde", "boa noite", "ajuda", "menu", "quem e voces", "oque voces fazem", "duvida", "pergunta", "socorro"], resposta: "Ola! 👋 Sou o assistente da **LeadsProspect**. Estou aqui para explicar **o que e o sistema, para que serve e como ele funciona**.\n\nPosso te mostrar:\n1. **O que e** e para que serve\n2. **Para quem e** indicado\n3. **Como funciona** — busca, enriquecimento e disparo\n4. **O que resolve** no dia a dia\n5. **Recursos** — WhatsApp, inbox, IA e painel\n6. **Duvidas** sobre dados reais e seguranca\n\nO que voce quer entender melhor?" },
    { chaves: ["o que e", "o que fazem", "sobre", "produto", "plataforma", "lead prospect", "leadsprospect", "como funciona", "como que funciona", "funciona", "me explica", "explica ai", "explique"], resposta: "A **LeadsProspect** e um sistema feito para **encontrar clientes B2B e dar o primeiro contato** de forma automatica.\n\nPense nela como uma assistente de prospeccao que trabalha o dia todo:\n1. Ela **procura empresas** com o perfil que voce definiu (nicho e regiao).\n2. **Completa os dados** dessas empresas com CNPJ, socios, e-mail e WhatsApp confirmado — tudo obtido de fontes reais.\n3. **Escreve e envia a primeira mensagem** de um jeito natural, respeitando pausas e horarios.\n4. **Guarda as respostas** num inbox unico e chama uma pessoa quando o lead pede atendimento humano.\n\nOu seja: ela faz a parte repetitiva de procurar e abordar, para o tempo de voces ser usado para conversar de verdade." },
    { chaves: ["para quem", "publico", "público", "indicado", "serve para", "pra que serve", "para que serve", "serve", "para que e", "pra que e"], resposta: "O sistema e indicado para **empresas que precisam encontrar clientes B2B ativamente** em vez de esperar indicacao.\n\nFunciona bem para:\n- prestadores de servico local (clinicas, escritorios, oficinas);\n- empresas que vendem para outras empresas (B2B);\n- equipes comerciais que gastam muito tempo procurando contato;\n- negocios que querem responder rapido e nao conseguem fora do horario.\n\nSe a sua empresa hoje depende so de indicacao ou de propaganda paga, o sistema entra para **trazer e aquecer contatos novos** de forma organizada." },
    { chaves: ["o que resolve", "problema", "dificuldade", "perco tempo", "perder tempo", "nao consigo encontrar", "nao recebo"], resposta: "O sistema resolve quatro dores comuns:\n\n1. **Demora para encontrar clientes** — em vez de garimpar cidade por cidade, voce define o perfil e ele traz as empresas.\n2. **Contato incompleto** — completa CNPJ, socio, e-mail e WhatsApp com dados reais, deixando em branco o que nao acha.\n3. **Resposta lenta** — a primeira mensagem sai na hora, com pausas naturais, e a IA continua a conversa.\n4. **Conversa perdida** — tudo fica num inbox unico, e seu time e avisado quando alguem pede humano.\n\nResumindo: ele tira o trabalho repetitivo da prospeccao para a equipe focar em fechar." },
    { chaves: ["captura", "b2b", "encontrar clientes", "buscar leads", "prospeccao", "prospecção"], resposta: "Captura B2B e encontrar empresas que tem chance real de comprar de voce.\n\nO sistema busca em varias fontes:\n- **Google Maps** — empresas locais pelo nicho e cidade\n- **Instagram** — seguidores e engajadores de perfis do seu mercado\n- **LinkedIn** — tomadores de decisao (socio, gerente, diretor)\n- **Grupos de WhatsApp** — participantes de grupos do seu setor\n- **CNPJ / Receita** — dados oficiais da empresa\n\nVoce define o que procura e onde. O sistema encontra e ja deixa pronto para abordar." },
    { chaves: ["disparo", "dispara", "disparar", "enviar mensagem", "enviar mensagens", "automatico", "automaticamente", "whatsapp", "mensagem", "mensagens", "envio"], resposta: "O disparo e automatico, mas parece humano:\n\n1. As mensagens sao enviadas **uma por vez**.\n2. Ha **pausas de 10 a 30 minutos** entre elas — nada de centenas de mensagens de uma vez.\n3. Respeita **horario comercial** (9h as 18h).\n4. Usa **roteamento de chips** e notas de voz para parecer natural.\n5. A IA conduz a conversa com perguntas consultivas e so chama seu time quando o lead esta quente.\n\nTudo isso protege seus numeros de bloqueio e faz a mensagem chegar como se fosse uma pessoa real." },
    { chaves: ["enriquec", "cnpj", "socio", "dados reais", "receita", "whatsapp confirmado", "email"], resposta: "Aqui tem uma regra importante: **nada e inventado**.\n\nO sistema pega o nome da empresa e busca o **CNPJ na Receita Federal**. Com o CNPJ ele preenche razao social e socios. Depois procura e-mail e telefone e confirma se o numero e realmente WhatsApp.\n\nSe nao encontrar, o campo fica **em branco**. Preferimos deixar vazio a colocar dado errado — assim voce nunca aborda um contato falso.\n\nO resultado e um lead com informacoes confiaveis, pronto para a conversa." },
    { chaves: ["inbox", "caixa de entrada", "conversa", "humano", "atendente", "responder", "tempo real"], resposta: "Todas as respostas chegam num **inbox unico**, mesmo que voce tenha varios numeros de WhatsApp.\n\nVoce ve quem respondeu em tempo real e pode responder dali mesmo. Quando o cliente pede para falar com uma pessoa, o sistema para de responder automaticamente e avisa seu time no grupo — com nome, telefone e a ultima mensagem.\n\nNenhuma conversa se perde no meio do caminho." },
    { chaves: ["ia", "inteligencia artificial", "robo", "zya", "qualificar", "spin"], resposta: "A IA (ZIA) trabalha como uma SDR: ela inicia a conversa, faz perguntas consultivas e descobre se o lead tem interesse real.\n\nEla usa a tecnica **SPIN** — situacao, problema, implicacao e necessidade — para entender a dor antes de falar de solucao.\n\nQuando o lead demonstra interesse, reclama ou pede humano, ela te avisa. E voce pode **treinar a IA** com o seu negocio para ela falar do seu jeito, com sua persona e seus diferenciais." },
    { chaves: ["preco", "quanto custa", "valor", "plano", "assinatura", "pagamento", "gratis"], resposta: "Aqui no chat eu explico **como o sistema funciona e o que ele faz**. Sobre valores e planos, o time da Contatte pode te dar as informacoes certas para o seu caso.\n\n📱 WhatsApp: **(51) 9 8133-6191**\n✉️ E-mail: **contato@zplug.com.br**\n\nEnquanto isso, quer que eu explique alguma parte do sistema? Posso falar da busca, do enriquecimento, do disparo ou do inbox." },
    { chaves: ["comecar", "começar", "como usar", "primeiro passo", "teste", "demo", "experimentar", "acessar"], resposta: "O sistema e usado assim:\n\n1. Voce conta **o que faz e quem e seu cliente ideal** — isso orienta a busca e a forma de falar.\n2. Escolhe **o nicho e a regiao** onde quer encontrar empresas.\n3. Conecta **um numero de WhatsApp** para o envio.\n4. Confere o **briefing e o prompt** para a IA falar do seu jeito.\n5. Executa com **poucos leads primeiro**, ve como saiu, e so depois aumenta.\n\n👉 Acesso ao sistema: **https://prospecta.contatte.com.br/auth**\n\nQuer que eu detalhe algum desses passos?" },
    { chaves: ["contato", "falar", "whatsapp da empresa", "e-mail", "email", "telefone", "atendimento"], resposta: "Se ficou alguma duvida sobre **o que e o sistema ou para que serve**, fale com o time:\n\n📱 **WhatsApp:** (51) 9 8133-6191\n✉️ **E-mail:** contato@zplug.com.br\n📍 Canoas, RS\n\nPara ver a plataforma por dentro: **https://prospecta.contatte.com.br/auth**\n\nPode perguntar sem compromisso — estou aqui para explicar, nao para vender." },
    { chaves: ["relatorio", "metrica", "resultado", "acompanhar", "painel", "dashboard"], resposta: "O painel mostra o que esta acontecendo de verdade:\n\n- quantos leads foram encontrados e enriquecidos;\n- quantas mensagens foram entregues e lidas;\n- quais conversas estao ativas, qualificadas ou aguardando humano;\n- o desempenho de cada numero e canal.\n\nAssim voce sabe onde investir e onde ajustar, em vez de ficar no escuro." },
    { chaves: ["seguro", "seguranca", "bloquear", "banimento", "anti ban", "risco", "chip"], resposta: "Seguranca e uma prioridade. O sistema foi feito para **nao queimar seus numeros**:\n\n- pausas aleatorias entre envios (10 a 30 min);\n- horario comercial respeitado;\n- limite diario de mensagens;\n- rotacao entre chips;\n- notas de voz em parte dos envios.\n\nSe um numero nao e WhatsApp, ele nao entra na fila. Voce nao gasta tentativa em contato invalido." },
  ];
  var FALLBACK = "Nao tenho essa resposta pronta ainda, mas o time pode te ajudar a entender 😊\n\n📱 WhatsApp: **(51) 9 8133-6191**\n✉️ E-mail: **contato@zplug.com.br**\n\nOu reformule a pergunta — por exemplo: 'como funciona?', 'quanto custa?' ou 'como comecar?'.";
  function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }
  function responder(texto) {
    var p = norm(texto); if (!p) return FALLBACK;
    var melhor = null;
    for (var i = 0; i < REGRAS.length; i++) {
      var n = 0;
      for (var k = 0; k < REGRAS[i].chaves.length; k++) {
        var key = norm(REGRAS[i].chaves[k]);
        if (key.length <= 4) {
          if (new RegExp("(^|[^a-z0-9])" + key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)").test(p)) n++;
        } else if (p.indexOf(key) >= 0) n++;
      }
      if (n > 0 && (!melhor || n > melhor.n)) melhor = { n: n, resposta: REGRAS[i].resposta };
    }
    return melhor ? melhor.resposta : FALLBACK;
  }
  function md(t) {
    return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
      .replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>")
      .replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noreferrer" style="color:'+COR.primary+'">$1</a>')
      .replace(/\n/g,"<br>");
  }
  var css = document.createElement("style");
  css.textContent = [
    ".chat-embed{max-width:760px;margin:0 auto;padding:1rem}",
    ".chat-embed-title{font-family:'Orbitron',sans-serif;font-size:clamp(1.3rem,3vw,2rem);text-align:center;margin-bottom:.5rem;background:linear-gradient(135deg,#fff,#00f0ff);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}",
    ".chat-embed-sub{text-align:center;color:rgba(255,255,255,.55);font-size:.95rem;margin-bottom:1.5rem}",
    ".lp-chat-box{border-radius:18px;overflow:hidden;background:#050508;border:1px solid rgba(0,240,255,.35);box-shadow:0 18px 50px rgba(0,0,0,.45);font-family:'Rajdhani',system-ui,sans-serif;display:flex;flex-direction:column;height:520px}",
    "#lp-chat-head{padding:13px 16px;background:linear-gradient(135deg,rgba(0,240,255,.16),rgba(123,47,255,.16));border-bottom:1px solid rgba(0,240,255,.2);display:flex;align-items:center;justify-content:space-between}",
    "#lp-chat-head b{color:#fff;font-size:1.02rem}",
    "#lp-chat-head small{display:block;color:#00ff88;font-size:.75rem}",
    "#lp-chat-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}",
    "#lp-chat-body .msg{max-width:88%;padding:10px 13px;border-radius:13px;font-size:.92rem;line-height:1.5;color:#eafff2}",
    "#lp-chat-body .bot{align-self:flex-start;background:rgba(0,240,255,.09);border:1px solid rgba(0,240,255,.22)}",
    "#lp-chat-body .user{align-self:flex-end;background:rgba(123,47,255,.22);border:1px solid rgba(123,47,255,.4)}",
    "#lp-chat-body .typing{color:rgba(255,255,255,.5);font-size:.8rem}",
    ".lp-chat-sugestoes{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}",
    ".lp-chat-chip{background:rgba(0,240,255,.08);border:1px solid rgba(0,240,255,.3);border-radius:99px;color:#d7f9ff;font-size:.78rem;padding:6px 11px;cursor:pointer;transition:.2s;font-family:inherit}",
    ".lp-chat-chip:hover{background:rgba(0,240,255,.2);border-color:#00f0ff;transform:translateY(-1px)}",
    "#lp-chat-form{display:flex;gap:8px;padding:12px;border-top:1px solid rgba(0,240,255,.18)}",
    "#lp-chat-input{flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid rgba(0,240,255,.3);background:rgba(255,255,255,.04);color:#fff;outline:none;font-family:inherit;font-size:.92rem}",
    "#lp-chat-send{border:0;border-radius:10px;padding:0 16px;cursor:pointer;font-weight:700;background:linear-gradient(135deg,#00f0ff,#7b2fff);color:#050508}",
    "@media(max-width:480px){.lp-chat-box{height:460px}}"
  ].join("\n");
  document.head.appendChild(css);
  var sec=document.createElement("section");
  sec.className="chat-embed";
  sec.id="chat";
  sec.innerHTML='<h2 class="chat-embed-title">Tire suas dúvidas</h2>'+
    '<p class="chat-embed-sub">Pergunte o que é o LeadsProspect, para que serve e como funciona — sem compromisso.</p>'+
    '<div class="lp-chat-box"><div id="lp-chat-head"><div><b>LeadsProspect · Ajuda</b><small>● Online agora</small></div></div>'+
    '<div id="lp-chat-body"></div>'+
    '<div class="lp-chat-sugestoes" id="lp-chat-sugestoes">'+
      ['O que é?','Como funciona?','Para que serve?','Captura de leads','Como configura o prompt?','Quanto custa?']
        .map(function(q){return '<button type="button" class="lp-chat-chip" data-q="'+q+'">'+q+'</button>';}).join('')+
    '</div>'+
    '<form id="lp-chat-form"><input id="lp-chat-input" placeholder="Ex: como funciona?" autocomplete="off">'+
    '<button id="lp-chat-send" type="submit">Enviar</button></form></div>';
  var sobre=document.querySelector(".about-section");
  if(sobre) sobre.parentNode.insertBefore(sec,sobre); else document.body.appendChild(sec);
  var win=sec;
  var body=win.querySelector("#lp-chat-body"), input=win.querySelector("#lp-chat-input"), form=win.querySelector("#lp-chat-form");
  function add(t,q){var d=document.createElement("div");d.className="msg "+q;d.innerHTML=md(t);body.appendChild(d);body.scrollTop=body.scrollHeight;}
  add("Ola! 👋 Sou o assistente da **LeadsProspect**. Estou aqui para explicar **o que e o sistema, para que serve e como funciona**. Pode perguntar sem compromisso — o que voce quer entender primeiro?","bot");
  function enviar(t){
    t=String(t||"").trim(); if(!t) return;
    input.value=""; add(t,"user");
    var d=document.createElement("div"); d.className="typing"; d.textContent="digitando...";
    body.appendChild(d); body.scrollTop=body.scrollHeight;
    setTimeout(function(){ d.remove(); add(responder(t),"bot"); },450);
  }
  form.addEventListener("submit",function(e){e.preventDefault();enviar(input.value);});
  document.querySelectorAll("#lp-chat-sugestoes .lp-chat-chip").forEach(function(b){
    b.addEventListener("click",function(){ enviar(b.getAttribute("data-q")); });
  });
})();
