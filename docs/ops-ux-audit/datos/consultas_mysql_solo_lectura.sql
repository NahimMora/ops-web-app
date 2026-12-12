-- HolaSalta Ops - consultas de AGREGADOS, solo lectura (SELECT), para correr en phpMyAdmin de Hostinger.
-- Por qué existe: durante la auditoría R2 (12/12/2026) no hubo credenciales de MySQL en FERNANDO ni sesión
-- autenticada del panel, así que estos agregados NO se pudieron leer. Ninguna consulta devuelve texto de
-- noticias, payloads, URL, grupos ni correos: solo conteos por tipo/estado/día. Horas en UTC; Argentina = UTC-3.
-- No modifican datos. No pegar resultados que contengan correos; usar el alias "cuenta_n" de abajo.

-- 1) Volumen por tipo y estado final (todo el historial que conserve la tabla)
SELECT type, status, COUNT(*) AS n, MIN(created_at) AS desde, MAX(created_at) AS hasta
FROM commands GROUP BY type, status ORDER BY n DESC;

-- 2) Por semana (lunes) y tipo: para ver cómo cambió el uso
SELECT DATE_SUB(DATE(CONVERT_TZ(created_at,'+00:00','-03:00')), INTERVAL WEEKDAY(CONVERT_TZ(created_at,'+00:00','-03:00')) DAY) AS semana,
       type, COUNT(*) AS n
FROM commands GROUP BY semana, type ORDER BY semana, n DESC;

-- 3) Cuántas cuentas hay y cuánto se reparte el uso (sin mostrar correos)
SELECT DENSE_RANK() OVER (ORDER BY created_by) AS cuenta_n, COUNT(*) AS comandos,
       SUM(type LIKE 'xvideo.%') AS videos, SUM(type LIKE 'news.%' OR type LIKE 'scraper.%') AS noticias,
       SUM(type LIKE 'instagram.%') AS instagram
FROM commands GROUP BY created_by;

-- 4) Reintentos y errores: ¿cuáles fallan más y con qué código?
SELECT type, error_code, COUNT(*) AS n, SUM(attempt_count>1) AS con_reintento
FROM commands WHERE status IN ('failed','requires_attention','completed_unverified','partial_success','waiting_manual_retry')
GROUP BY type, error_code ORDER BY n DESC;

-- 5) Cuánto tardan los pedidos (mediana aproximada no existe en MySQL: promedio y máximo por tipo, en segundos)
SELECT type, COUNT(*) AS n, ROUND(AVG(TIMESTAMPDIFF(SECOND,created_at,completed_at))) AS seg_prom,
       MAX(TIMESTAMPDIFF(SECOND,created_at,completed_at)) AS seg_max
FROM commands WHERE completed_at IS NOT NULL GROUP BY type ORDER BY n DESC;

-- 6) Horas del día (Argentina) en que se piden cosas, por tipo de grupo
SELECT HOUR(CONVERT_TZ(created_at,'+00:00','-03:00')) AS hora_ar, COUNT(*) AS n FROM commands GROUP BY hora_ar ORDER BY hora_ar;

-- 7) Auditoría: acciones por tipo de actor y resultado (sin actor_id ni metadata)
SELECT actor_type, action, result, COUNT(*) AS n FROM audit_log GROUP BY actor_type, action, result ORDER BY n DESC;

-- 8) Sesiones: ¿cuántas y de cuántos días distintos? (el servidor no guarda user-agent ni IP: no se puede saber celular/PC)
SELECT COUNT(*) AS sesiones, COUNT(DISTINCT user_id) AS cuentas, COUNT(DISTINCT DATE(created_at)) AS dias_con_sesion,
       MIN(created_at) AS desde, MAX(created_at) AS hasta FROM sessions;

-- 9) Notificaciones leídas vs generadas
SELECT (SELECT COUNT(*) FROM notifications) AS notificaciones, (SELECT COUNT(*) FROM notification_reads) AS lecturas;

-- 10) Subidas temporales de video (archivo local): estado
SELECT status, COUNT(*) AS n FROM temporary_media_uploads GROUP BY status;
