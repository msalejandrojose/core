-- AlterTable
ALTER TABLE `api_section` ADD COLUMN `required_level` ENUM('NONE', 'READ', 'WRITE', 'DELETE', 'ADMIN') NULL;
