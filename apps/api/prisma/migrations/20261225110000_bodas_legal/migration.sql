-- Legal mínimo de Unaly: textos con versiones, aceptaciones, acuerdos con
-- fincas, papelera, borrado de datos y peticiones de invitados.

-- AlterTable
ALTER TABLE `wedding` ADD COLUMN `data_erased_at` DATETIME(3) NULL,
    ADD COLUMN `deleted_at` DATETIME(3) NULL,
    ADD COLUMN `deleted_reason` VARCHAR(200) NULL;

-- AlterTable
ALTER TABLE `wedding_guest_group` ADD COLUMN `health_consent_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `wedding_legal_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `owner_name` VARCHAR(200) NULL,
    `tax_id` VARCHAR(20) NULL,
    `address` VARCHAR(300) NULL,
    `privacy_email` VARCHAR(255) NULL,
    `jurisdiction` VARCHAR(300) NULL,
    `hosting` VARCHAR(600) NULL,
    `retention_days` INTEGER NULL,
    `retention_since` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_legal_document` (
    `id` CHAR(36) NOT NULL,
    `kind` ENUM('TERMS', 'PRIVACY', 'NOTICE', 'DPA', 'RETENTION') NOT NULL,
    `version` INTEGER NOT NULL,
    `source` TEXT NOT NULL,
    `text` TEXT NULL,
    `published_at` DATETIME(3) NULL,
    `published_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_legal_document_kind_version_key`(`kind`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_legal_acceptance` (
    `id` CHAR(36) NOT NULL,
    `document_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NULL,
    `email` VARCHAR(255) NOT NULL,
    `ip_address` VARCHAR(45) NULL,
    `user_agent` VARCHAR(500) NULL,
    `accepted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_legal_acceptance_user_id_idx`(`user_id`),
    UNIQUE INDEX `wedding_legal_acceptance_document_id_user_id_key`(`document_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_processor_agreement` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NULL,
    `supplier_id` CHAR(36) NULL,
    `version` INTEGER NOT NULL,
    `sent_at` DATETIME(3) NULL,
    `signed_at` DATE NULL,
    `signer_name` VARCHAR(200) NULL,
    `file_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_processor_agreement_venue_id_version_key`(`venue_id`, `version`),
    UNIQUE INDEX `wedding_processor_agreement_supplier_id_version_key`(`supplier_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_data_request` (
    `id` CHAR(36) NOT NULL,
    `kind` ENUM('ACCESS', 'RECTIFY', 'ERASE') NOT NULL,
    `status` ENUM('OPEN', 'DONE', 'REJECTED') NOT NULL DEFAULT 'OPEN',
    `name` VARCHAR(200) NOT NULL,
    `email` VARCHAR(255) NULL,
    `message` TEXT NULL,
    `wedding_id` CHAR(36) NULL,
    `guest_id` CHAR(36) NULL,
    `due_date` DATE NOT NULL,
    `resolved_at` DATETIME(3) NULL,
    `resolved_by_id` CHAR(36) NULL,
    `resolution` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_data_request_status_due_date_idx`(`status`, `due_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_file_purge` (
    `file_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`file_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `wedding_deleted_at_idx` ON `wedding`(`deleted_at`);

-- AddForeignKey
ALTER TABLE `wedding_legal_document` ADD CONSTRAINT `wedding_legal_document_published_by_id_fkey` FOREIGN KEY (`published_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_legal_acceptance` ADD CONSTRAINT `wedding_legal_acceptance_document_id_fkey` FOREIGN KEY (`document_id`) REFERENCES `wedding_legal_document`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_legal_acceptance` ADD CONSTRAINT `wedding_legal_acceptance_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_processor_agreement` ADD CONSTRAINT `wedding_processor_agreement_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_processor_agreement` ADD CONSTRAINT `wedding_processor_agreement_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_processor_agreement` ADD CONSTRAINT `wedding_processor_agreement_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_data_request` ADD CONSTRAINT `wedding_data_request_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_data_request` ADD CONSTRAINT `wedding_data_request_guest_id_fkey` FOREIGN KEY (`guest_id`) REFERENCES `wedding_guest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_data_request` ADD CONSTRAINT `wedding_data_request_resolved_by_id_fkey` FOREIGN KEY (`resolved_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_file_purge` ADD CONSTRAINT `wedding_file_purge_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `stored_file`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

