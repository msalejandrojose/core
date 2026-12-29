-- Un cambio por sentencia: TiDB no admite varios en el mismo ALTER TABLE.

-- AlterTable: los datos de cada uno. Los de contacto son los de la persona 1.
ALTER TABLE `wedding` ADD COLUMN `partner_a_last_name` VARCHAR(120) NULL;
ALTER TABLE `wedding` ADD COLUMN `partner_b_last_name` VARCHAR(120) NULL;
ALTER TABLE `wedding` ADD COLUMN `partner_b_email` VARCHAR(255) NULL;
ALTER TABLE `wedding` ADD COLUMN `partner_b_phone` VARCHAR(30) NULL;

-- AlterTable: las canciones pasan antes por los novios.
ALTER TABLE `wedding_song` ADD COLUMN `accepted_at` DATETIME(3) NULL;

-- Las que ya le llegaban al DJ le siguen llegando.
UPDATE `wedding_song` SET `accepted_at` = `created_at` WHERE `removed_at` IS NULL;

-- AlterTable: las tareas que añade la finca.
ALTER TABLE `wedding_task` ADD COLUMN `by_venue` BOOLEAN NOT NULL DEFAULT false;
