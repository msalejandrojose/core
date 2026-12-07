-- Bodas: recordatorios y borradores del asistente (lo que propone y espera confirmación).
-- CreateTable
CREATE TABLE `wedding_reminder` (
    `id` CHAR(36) NOT NULL,
    `created_by_id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NULL,
    `title` VARCHAR(200) NOT NULL,
    `due_at` DATETIME(3) NOT NULL,
    `audience` ENUM('ME', 'COUPLE', 'VENUE') NOT NULL DEFAULT 'ME',
    `assignee_id` CHAR(36) NULL,
    `origin` ENUM('MANUAL', 'ASSISTANT') NOT NULL DEFAULT 'MANUAL',
    `done_at` DATETIME(3) NULL,
    `done_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_reminder_created_by_id_due_at_idx`(`created_by_id`, `due_at`),
    INDEX `wedding_reminder_wedding_id_audience_due_at_idx`(`wedding_id`, `audience`, `due_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_assistant_draft` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `conversation_id` CHAR(36) NULL,
    `agent_code` VARCHAR(64) NOT NULL,
    `kind` ENUM('MESSAGE', 'REMINDER') NOT NULL,
    `payload` JSON NOT NULL,
    `status` ENUM('PENDING', 'DONE', 'DISCARDED') NOT NULL DEFAULT 'PENDING',
    `result_id` CHAR(36) NULL,
    `resolved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_assistant_draft_user_id_conversation_id_created_at_idx`(`user_id`, `conversation_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_reminder` ADD CONSTRAINT `wedding_reminder_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_reminder` ADD CONSTRAINT `wedding_reminder_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_reminder` ADD CONSTRAINT `wedding_reminder_assignee_id_fkey` FOREIGN KEY (`assignee_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_reminder` ADD CONSTRAINT `wedding_reminder_done_by_id_fkey` FOREIGN KEY (`done_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_assistant_draft` ADD CONSTRAINT `wedding_assistant_draft_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_assistant_draft` ADD CONSTRAINT `wedding_assistant_draft_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `ai_conversation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

