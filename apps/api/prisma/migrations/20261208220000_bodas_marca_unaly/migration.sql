-- Cambio de marca Velada → Unaly: los agentes del asistente pasan de
-- `velada-*` a `unaly-*` (el código fija la vista), y con ellos los borradores
-- pendientes. Nombre e instrucciones se actualizan solo donde decían "Velada",
-- así lo editado a mano en el backoffice se conserva.
UPDATE `ai_agent`
SET `code` = REPLACE(`code`, 'velada-', 'unaly-'),
    `name` = REPLACE(`name`, 'Velada', 'Unaly'),
    `instructions` = REPLACE(`instructions`, 'Velada', 'Unaly')
WHERE `code` IN ('velada-organizador', 'velada-finca', 'velada-novios')
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT `code` FROM `ai_agent`) AS `nuevos`
    WHERE `nuevos`.`code` = REPLACE(`ai_agent`.`code`, 'velada-', 'unaly-')
  );

UPDATE `wedding_assistant_draft`
SET `agent_code` = REPLACE(`agent_code`, 'velada-', 'unaly-')
WHERE `agent_code` IN ('velada-organizador', 'velada-finca', 'velada-novios');
