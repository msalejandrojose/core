-- AlterTable
ALTER TABLE `wedding_guest` ADD COLUMN `health_noted_at` DATETIME(3) NULL;

-- Lo que ya estaba apuntado sin el permiso del grupo queda por confirmar.
UPDATE `wedding_guest` g
JOIN `wedding_guest_group` gr ON gr.`id` = g.`group_id`
SET g.`health_noted_at` = g.`updated_at`
WHERE gr.`health_consent_at` IS NULL
  AND (
    COALESCE(TRIM(g.`dietary_notes`), '') <> ''
    OR g.`diet` IS NOT NULL
    OR g.`is_pregnant` = true
    OR g.`severe_allergy` = true
    OR EXISTS (SELECT 1 FROM `wedding_guest_allergen` a WHERE a.`guest_id` = g.`id`)
  );
