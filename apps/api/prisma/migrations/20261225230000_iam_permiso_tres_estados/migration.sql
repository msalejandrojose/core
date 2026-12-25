-- AlterTable
ALTER TABLE `user_api_section_permission` ADD COLUMN `max_level` ENUM('NONE', 'READ', 'WRITE', 'DELETE', 'ADMIN') NULL;

-- Lo que ya había fijaba el nivel exacto: que siga siendo así.
UPDATE `user_api_section_permission` SET `max_level` = `permission_level`;
