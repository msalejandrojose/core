-- Bodas fase 1: acceso con enlace por email, localidad de la finca y contacto de la pareja.
-- AlterTable
ALTER TABLE `user` ADD COLUMN `magic_link_expires_at` DATETIME(3) NULL,
    ADD COLUMN `magic_link_token_hash` CHAR(64) NULL;

-- AlterTable
ALTER TABLE `wedding_venue` ADD COLUMN `city` VARCHAR(120) NULL;

-- AlterTable
ALTER TABLE `wedding` ADD COLUMN `contact_email` VARCHAR(255) NULL,
    ADD COLUMN `contact_phone` VARCHAR(30) NULL,
    ADD COLUMN `lead_source` VARCHAR(120) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `user_magic_link_token_hash_key` ON `user`(`magic_link_token_hash`);

