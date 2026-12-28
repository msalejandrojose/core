-- AlterTable
-- Los platos que ya existen quedan sin revisar: nadie los ha confirmado.
ALTER TABLE `wedding_dish` ADD COLUMN `allergens_reviewed_at` DATETIME(3) NULL,
    ADD COLUMN `allergens_reviewed_by_id` CHAR(36) NULL;

-- AddForeignKey
ALTER TABLE `wedding_dish` ADD CONSTRAINT `wedding_dish_allergens_reviewed_by_id_fkey` FOREIGN KEY (`allergens_reviewed_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
