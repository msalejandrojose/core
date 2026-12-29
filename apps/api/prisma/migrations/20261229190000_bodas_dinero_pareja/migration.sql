-- Un cambio por sentencia: TiDB no admite varios en el mismo ALTER TABLE.

-- AlterTable
ALTER TABLE `wedding_budget_item` ADD COLUMN `by_couple` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `wedding_budget_item` ADD COLUMN `is_venue` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `wedding_gift_contribution` ADD COLUMN `thing` VARCHAR(160) NULL;
ALTER TABLE `wedding_gift_contribution` MODIFY `gift_id` CHAR(36) NULL;
ALTER TABLE `wedding_gift_contribution` MODIFY `method` ENUM('TRANSFER', 'BIZUM', 'CASH') NULL;

-- AlterTable
ALTER TABLE `wedding_payment` ADD COLUMN `by_couple` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `wedding_quote` ADD COLUMN `by_couple` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `wedding_quote` ADD COLUMN `covers` JSON NULL;
ALTER TABLE `wedding_quote` ADD COLUMN `offer_id` CHAR(36) NULL;
ALTER TABLE `wedding_quote` ADD COLUMN `vat_bps` INTEGER NULL;

-- AlterTable
ALTER TABLE `wedding_venue_offer` ADD COLUMN `accepted_at` DATETIME(3) NULL;
ALTER TABLE `wedding_venue_offer` ADD COLUMN `declined_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `wedding_venue_offer_event` MODIFY `kind` ENUM('CREATED', 'SENT', 'CHANGED', 'VIEWED', 'INTERESTED', 'ACCEPTED', 'DECLINED', 'MESSAGE', 'SIGNATURE_ASKED', 'SIGNED', 'DEPOSIT_PAID', 'ORGANIZATION_TOLD', 'WEDDING_CREATED', 'CANCELLED') NOT NULL;

-- CreateTable
CREATE TABLE `wedding_budget_version` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `chosen_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_budget_version_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_budget_pick` (
    `version_id` CHAR(36) NOT NULL,
    `budget_item_id` CHAR(36) NOT NULL,
    `quote_id` CHAR(36) NULL,

    INDEX `wedding_budget_pick_budget_item_id_idx`(`budget_item_id`),
    INDEX `wedding_budget_pick_quote_id_idx`(`quote_id`),
    PRIMARY KEY (`version_id`, `budget_item_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `wedding_quote_offer_id_key` ON `wedding_quote`(`offer_id`);

-- AddForeignKey
ALTER TABLE `wedding_quote` ADD CONSTRAINT `wedding_quote_offer_id_fkey` FOREIGN KEY (`offer_id`) REFERENCES `wedding_venue_offer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_budget_version` ADD CONSTRAINT `wedding_budget_version_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_budget_pick` ADD CONSTRAINT `wedding_budget_pick_version_id_fkey` FOREIGN KEY (`version_id`) REFERENCES `wedding_budget_version`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_budget_pick` ADD CONSTRAINT `wedding_budget_pick_budget_item_id_fkey` FOREIGN KEY (`budget_item_id`) REFERENCES `wedding_budget_item`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_budget_pick` ADD CONSTRAINT `wedding_budget_pick_quote_id_fkey` FOREIGN KEY (`quote_id`) REFERENCES `wedding_quote`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Los que no llevaban el IVA incluido no decían cuánto: el general.
UPDATE `wedding_quote` SET `vat_bps` = 2100 WHERE `includes_vat` = false;

-- La partida del lugar, donde la hubiera.
UPDATE `wedding_budget_item` i
JOIN `wedding_supplier_category` c ON c.`id` = i.`category_id`
SET i.`is_venue` = true
WHERE c.`code` = 'venue';
