-- Workers agendados (pg_cron)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule('dispatch-worker','* * * * *', $sql$
  SET app.supabase_url = 'https://prospecta.contatte.com.br';
  SET app.supabase_service_role_key = '${SERVICE_ROLE_KEY}';
  SELECT net.http_post(
    url := current_setting('app.supabase_url', true) || '/functions/v1/dispatch-worker',
    headers := jsonb_build_object('Authorization','Bearer ' || current_setting('app.supabase_service_role_key', true),'Content-Type','application/json'),
    body := '{}');
$sql$);

SELECT cron.schedule('qualification-worker','* * * * *', $sql$
  SET app.supabase_url = 'https://prospecta.contatte.com.br';
  SET app.supabase_service_role_key = '${SERVICE_ROLE_KEY}';
  SELECT net.http_post(
    url := current_setting('app.supabase_url', true) || '/functions/v1/qualification-worker',
    headers := jsonb_build_object('Authorization','Bearer ' || current_setting('app.supabase_service_role_key', true),'Content-Type','application/json'),
    body := '{}');
$sql$);
