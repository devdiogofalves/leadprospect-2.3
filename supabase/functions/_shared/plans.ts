// Recursos liberados por plano (menus + limites).
// As chaves de menu são as mesmas usadas em user_menu_permissions / AppSidebar (titleToKey).

export const MENU_BASE = [
  "comece_aqui", "dashboard", "google_maps", "grupos_whatsapp", "consulta_cnpj",
  "dadosbooster", "meus_leads", "leads_enriquecidos", "follow_ups", "inbox_unificado",
  "treinar_ia", "prompt_preview", "pipeline_crm", "whatsapp", "metricas",
  "saude_sistema", "apis", "identidade_empresa",
];

export const PLAN_MENU: Record<string, string[]> = {
  free: [...MENU_BASE],
  mensal: [...MENU_BASE, "disparo_booster", "disparo_humanizado", "linkedin_buscar", "linkedin_dm", "disparo_email", "google_calendar"],
  semestral: [
    ...MENU_BASE, "disparo_booster", "disparo_humanizado", "linkedin_buscar", "linkedin_dm",
    "disparo_email", "google_calendar", "instagram", "instagram_dm", "telegram",
    "prospeccao_automatica", "postagem", "canais",
  ],
  anual: [
    ...MENU_BASE, "disparo_booster", "disparo_humanizado", "linkedin_buscar", "linkedin_dm",
    "disparo_email", "google_calendar", "instagram", "instagram_dm", "telegram",
    "prospeccao_automatica", "postagem", "canais",
  ],
  whitelabel: [
    ...MENU_BASE, "disparo_booster", "disparo_humanizado", "linkedin_buscar", "linkedin_dm",
    "disparo_email", "google_calendar", "instagram", "instagram_dm", "telegram",
    "prospeccao_automatica", "postagem", "canais",
  ],
  // Legados
  trial: ["comece_aqui", "dashboard", "google_maps", "consulta_cnpj", "meus_leads", "whatsapp"],
  starter: [...MENU_BASE],
  pro: [...MENU_BASE, "disparo_booster", "disparo_humanizado", "linkedin_buscar", "linkedin_dm"],
  agency: [...MENU_BASE, "disparo_booster", "disparo_humanizado", "linkedin_buscar", "linkedin_dm", "disparo_email", "google_calendar"],
};

export function menusDoPlano(plan: string | null | undefined): string[] {
  return PLAN_MENU[String(plan ?? "free")] ?? [...MENU_BASE];
}

export interface LimitesPlano {
  chips_limit: number | null;
  dispatches_daily_limit: number | null;
  linkedin_enabled: boolean;
  instagram_enabled: boolean;
  email_dispatch_enabled: boolean;
  reseller_enabled: boolean;
  billing_cycle: string;
  rebuilds_limit?: number;
  setup_fee_paid?: number;
}

export const PLAN_LIMITS: Record<string, LimitesPlano> = {
  trial:      { chips_limit: 1,    dispatches_daily_limit: 20,   linkedin_enabled: false, instagram_enabled: false, email_dispatch_enabled: false, reseller_enabled: false, billing_cycle: "monthly" },
  free:       { chips_limit: 1,    dispatches_daily_limit: 50,   linkedin_enabled: false, instagram_enabled: false, email_dispatch_enabled: false, reseller_enabled: false, billing_cycle: "monthly" },
  mensal:     { chips_limit: 3,    dispatches_daily_limit: 500,  linkedin_enabled: true,  instagram_enabled: false, email_dispatch_enabled: true,  reseller_enabled: false, billing_cycle: "monthly" },
  semestral:  { chips_limit: 5,    dispatches_daily_limit: 2000, linkedin_enabled: true,  instagram_enabled: true,  email_dispatch_enabled: true,  reseller_enabled: false, billing_cycle: "semestral" },
  anual:      { chips_limit: 10,   dispatches_daily_limit: null, linkedin_enabled: true,  instagram_enabled: true,  email_dispatch_enabled: true,  reseller_enabled: false, billing_cycle: "annual" },
  whitelabel: { chips_limit: null, dispatches_daily_limit: null, linkedin_enabled: true,  instagram_enabled: true,  email_dispatch_enabled: true,  reseller_enabled: true,  billing_cycle: "monthly", rebuilds_limit: 3, setup_fee_paid: 5500 },
  starter:    { chips_limit: 1,    dispatches_daily_limit: 50,   linkedin_enabled: false, instagram_enabled: false, email_dispatch_enabled: false, reseller_enabled: false, billing_cycle: "monthly" },
  pro:        { chips_limit: 3,    dispatches_daily_limit: 200,  linkedin_enabled: true,  instagram_enabled: true,  email_dispatch_enabled: false, reseller_enabled: false, billing_cycle: "monthly" },
  agency:     { chips_limit: null, dispatches_daily_limit: null, linkedin_enabled: true,  instagram_enabled: true,  email_dispatch_enabled: true,  reseller_enabled: false, billing_cycle: "monthly" },
};

export function limitesDoPlano(plan: string | null | undefined): LimitesPlano {
  return PLAN_LIMITS[String(plan ?? "free")] ?? PLAN_LIMITS.free;
}
