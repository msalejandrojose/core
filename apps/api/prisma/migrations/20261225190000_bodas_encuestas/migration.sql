-- AlterTable
ALTER TABLE `form` ADD COLUMN `managed_by` VARCHAR(80) NULL;

-- CreateTable
CREATE TABLE `wedding_survey` (
    `audience` ENUM('COUPLE', 'GUESTS') NOT NULL,
    `form_id` CHAR(36) NOT NULL,
    `first_day` INTEGER NOT NULL,
    `reminder_day` INTEGER NULL,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_survey_form_id_key`(`form_id`),
    PRIMARY KEY (`audience`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_survey_settings` (
    `wedding_id` CHAR(36) NOT NULL,
    `ask_guests` BOOLEAN NOT NULL DEFAULT true,
    `ask_message` BOOLEAN NOT NULL DEFAULT true,
    `handled_at` DATETIME(3) NULL,
    `handled_by_id` CHAR(36) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`wedding_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_survey_mail` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `recipient_id` CHAR(36) NOT NULL,
    `guest_id` CHAR(36) NULL,
    `is_reminder` BOOLEAN NOT NULL DEFAULT false,
    `attempts` INTEGER NOT NULL DEFAULT 1,
    `sent_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_survey_mail_guest_id_idx`(`guest_id`),
    UNIQUE INDEX `wedding_survey_mail_wedding_id_recipient_id_is_reminder_key`(`wedding_id`, `recipient_id`, `is_reminder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_survey_response` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `audience` ENUM('COUPLE', 'GUESTS') NOT NULL,
    `respondent_id` CHAR(36) NOT NULL,
    `guest_id` CHAR(36) NULL,
    `answers` JSON NOT NULL,
    `schema_snapshot` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_survey_response_respondent_id_key`(`respondent_id`),
    UNIQUE INDEX `wedding_survey_response_guest_id_key`(`guest_id`),
    INDEX `wedding_survey_response_wedding_id_audience_created_at_idx`(`wedding_id`, `audience`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_review` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `rating` INTEGER NOT NULL,
    `text` TEXT NOT NULL,
    `signs_with_names` BOOLEAN NOT NULL DEFAULT true,
    `signature` VARCHAR(255) NOT NULL,
    `wedding_date` DATE NOT NULL,
    `published_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `reply` TEXT NULL,
    `replied_at` DATETIME(3) NULL,
    `withdrawn_at` DATETIME(3) NULL,
    `withdrawn_by_id` CHAR(36) NULL,
    `withdrawn_reason` ENUM('INSULTS', 'PERSONAL_DATA', 'NOT_REAL', 'REQUESTED') NULL,
    `withdrawn_note` VARCHAR(500) NULL,

    UNIQUE INDEX `wedding_review_wedding_id_key`(`wedding_id`),
    INDEX `wedding_review_venue_id_withdrawn_at_wedding_date_idx`(`venue_id`, `withdrawn_at`, `wedding_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_survey` ADD CONSTRAINT `wedding_survey_form_id_fkey` FOREIGN KEY (`form_id`) REFERENCES `form`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_survey_settings` ADD CONSTRAINT `wedding_survey_settings_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_survey_mail` ADD CONSTRAINT `wedding_survey_mail_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_survey_mail` ADD CONSTRAINT `wedding_survey_mail_guest_id_fkey` FOREIGN KEY (`guest_id`) REFERENCES `wedding_guest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_survey_response` ADD CONSTRAINT `wedding_survey_response_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_survey_response` ADD CONSTRAINT `wedding_survey_response_guest_id_fkey` FOREIGN KEY (`guest_id`) REFERENCES `wedding_guest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_review` ADD CONSTRAINT `wedding_review_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_review` ADD CONSTRAINT `wedding_review_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Las dos encuestas, con las preguntas de partida.
INSERT INTO `form` (`id`, `title`, `description`, `schema`, `status`, `managed_by`, `updated_at`) VALUES
    ('5e2c0b1e-6c1a-4b53-9d0e-1f0b7a3c0001', 'Bodas: encuesta a los novios', 'Se cambia en Bodas, en Encuestas.', '{"version": 1, "fields": [{"key": "venue", "type": "rating", "label": "La finca", "required": true, "max": 5}, {"key": "food", "type": "rating", "label": "La comida y la bebida", "required": true, "max": 5}, {"key": "organization", "type": "rating", "label": "La organización de Unaly", "required": true, "max": 5}, {"key": "app", "type": "rating", "label": "La app y la web de la boda", "max": 5}, {"key": "improve", "type": "textarea", "label": "¿Qué mejoraríais?", "maxLength": 2000, "rows": 3}]}', 'PUBLISHED', 'Bodas, en Encuestas', CURRENT_TIMESTAMP(3)),
    ('5e2c0b1e-6c1a-4b53-9d0e-1f0b7a3c0002', 'Bodas: encuesta a los invitados', 'Se cambia en Bodas, en Encuestas.', '{"version": 1, "fields": [{"key": "venue", "type": "rating", "label": "El lugar", "required": true, "max": 5}, {"key": "food", "type": "rating", "label": "La comida y la bebida", "required": true, "max": 5}, {"key": "party", "type": "rating", "label": "La fiesta", "required": true, "max": 5}, {"key": "message", "type": "textarea", "label": "Un mensaje para los novios", "maxLength": 2000, "rows": 3}]}', 'PUBLISHED', 'Bodas, en Encuestas', CURRENT_TIMESTAMP(3));

INSERT INTO `wedding_survey` (`audience`, `form_id`, `first_day`, `reminder_day`, `updated_at`) VALUES
    ('COUPLE', '5e2c0b1e-6c1a-4b53-9d0e-1f0b7a3c0001', 7, 20, CURRENT_TIMESTAMP(3)),
    ('GUESTS', '5e2c0b1e-6c1a-4b53-9d0e-1f0b7a3c0002', 2, 8, CURRENT_TIMESTAMP(3));
