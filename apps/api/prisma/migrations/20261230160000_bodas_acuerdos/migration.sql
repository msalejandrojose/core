-- CreateTable
CREATE TABLE `wedding_agreement` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `quote_id` CHAR(36) NULL,
    `name` VARCHAR(160) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `total_cents` INTEGER NULL,
    `token` VARCHAR(64) NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `sent_revision` INTEGER NULL,
    `opened_at` DATETIME(3) NULL,
    `confirmed_revision` INTEGER NULL,
    `confirmed_at` DATETIME(3) NULL,
    `confirmed_by` VARCHAR(120) NULL,
    `supplier_note` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_agreement_quote_id_key`(`quote_id`),
    UNIQUE INDEX `wedding_agreement_token_key`(`token`),
    INDEX `wedding_agreement_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_agreement_item` (
    `id` CHAR(36) NOT NULL,
    `agreement_id` CHAR(36) NOT NULL,
    `section` ENUM('INCLUDED', 'EXTRA', 'DEADLINE', 'OTHER') NOT NULL,
    `text` TEXT NOT NULL,
    `amount_cents` INTEGER NULL,
    `due_date` DATE NULL,
    `source` VARCHAR(300) NULL,
    `unclear` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `answer` ENUM('OK', 'CHANGE') NULL,
    `answer_note` TEXT NULL,

    INDEX `wedding_agreement_item_agreement_id_idx`(`agreement_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_agreement_event` (
    `id` CHAR(36) NOT NULL,
    `agreement_id` CHAR(36) NOT NULL,
    `kind` ENUM('SENT', 'CONFIRMED', 'ASKED', 'CHANGED') NOT NULL,
    `revision` INTEGER NOT NULL,
    `who` VARCHAR(160) NOT NULL,
    `detail` TEXT NULL,
    `snapshot` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_agreement_event_agreement_id_idx`(`agreement_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_agreement` ADD CONSTRAINT `wedding_agreement_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_agreement` ADD CONSTRAINT `wedding_agreement_quote_id_fkey` FOREIGN KEY (`quote_id`) REFERENCES `wedding_quote`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_agreement_item` ADD CONSTRAINT `wedding_agreement_item_agreement_id_fkey` FOREIGN KEY (`agreement_id`) REFERENCES `wedding_agreement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_agreement_event` ADD CONSTRAINT `wedding_agreement_event_agreement_id_fkey` FOREIGN KEY (`agreement_id`) REFERENCES `wedding_agreement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

