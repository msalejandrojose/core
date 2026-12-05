-- Bodas: modelo de datos inicial (fincas, bodas, invitados, presupuesto, tareas, documentos, mensajes y facturación).
-- CreateTable
CREATE TABLE `wedding_venue` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `legal_name` VARCHAR(200) NULL,
    `tax_id` VARCHAR(20) NULL,
    `email` VARCHAR(255) NULL,
    `phone` VARCHAR(30) NULL,
    `address` VARCHAR(255) NULL,
    `municipality_id` CHAR(36) NULL,
    `latitude` DECIMAL(9, 6) NULL,
    `longitude` DECIMAL(9, 6) NULL,
    `description` TEXT NULL,
    `max_capacity` INTEGER NULL,
    `commission_bps` INTEGER NOT NULL DEFAULT 800,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `cover_file_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_venue_slug_key`(`slug`),
    INDEX `wedding_venue_municipality_id_idx`(`municipality_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_member` (
    `venue_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `role` ENUM('MANAGER', 'STAFF') NOT NULL DEFAULT 'STAFF',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_venue_member_user_id_idx`(`user_id`),
    PRIMARY KEY (`venue_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_space` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `is_indoor` BOOLEAN NOT NULL DEFAULT false,
    `seated_capacity` INTEGER NULL,
    `standing_capacity` INTEGER NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_venue_space_venue_id_idx`(`venue_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_availability` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `space_id` CHAR(36) NULL,
    `date` DATE NOT NULL,
    `status` ENUM('AVAILABLE', 'HOLD', 'BOOKED', 'BLOCKED') NOT NULL,
    `hold_until` DATETIME(3) NULL,
    `wedding_id` CHAR(36) NULL,
    `notes` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_venue_availability_venue_id_date_idx`(`venue_id`, `date`),
    UNIQUE INDEX `wedding_venue_availability_venue_id_space_id_date_key`(`venue_id`, `space_id`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_staff` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NULL,
    `name` VARCHAR(160) NOT NULL,
    `position` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `email` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_venue_staff_venue_id_idx`(`venue_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_staff_assignment` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `staff_id` CHAR(36) NOT NULL,
    `role` VARCHAR(100) NULL,
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wedding_staff_assignment_wedding_id_staff_id_key`(`wedding_id`, `staff_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_allergen` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `wedding_allergen_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_dish` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `description` TEXT NULL,
    `course` ENUM('APPETIZER', 'STARTER', 'MAIN', 'DESSERT', 'CHILDREN', 'OTHER') NOT NULL,
    `is_vegetarian` BOOLEAN NOT NULL DEFAULT false,
    `is_vegan` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_dish_venue_id_idx`(`venue_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_dish_allergen` (
    `dish_id` CHAR(36) NOT NULL,
    `allergen_id` CHAR(36) NOT NULL,

    PRIMARY KEY (`dish_id`, `allergen_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_menu` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NULL,
    `name` VARCHAR(160) NOT NULL,
    `kind` ENUM('ADULT', 'CHILD', 'VEGETARIAN', 'VEGAN', 'GLUTEN_FREE', 'OTHER') NOT NULL DEFAULT 'ADULT',
    `price_per_person_cents` INTEGER NULL,
    `description` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sent_to_kitchen_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_menu_venue_id_idx`(`venue_id`),
    INDEX `wedding_menu_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_menu_dish` (
    `menu_id` CHAR(36) NOT NULL,
    `dish_id` CHAR(36) NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`menu_id`, `dish_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding` (
    `id` CHAR(36) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `partner_a_name` VARCHAR(120) NOT NULL,
    `partner_b_name` VARCHAR(120) NOT NULL,
    `date` DATE NULL,
    `status` ENUM('INQUIRY', 'BOOKED', 'CELEBRATED', 'CLOSED', 'CANCELLED') NOT NULL DEFAULT 'INQUIRY',
    `venue_id` CHAR(36) NULL,
    `coordinator_id` CHAR(36) NULL,
    `pack_id` CHAR(36) NULL,
    `estimated_guests` INTEGER NULL,
    `budget_target_cents` INTEGER NULL,
    `rsvp_deadline` DATE NULL,
    `public_slug` VARCHAR(120) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_public_slug_key`(`public_slug`),
    INDEX `wedding_date_idx`(`date`),
    INDEX `wedding_venue_id_date_idx`(`venue_id`, `date`),
    INDEX `wedding_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_couple` (
    `wedding_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_couple_user_id_idx`(`user_id`),
    PRIMARY KEY (`wedding_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_space_booking` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `space_id` CHAR(36) NOT NULL,
    `purpose` VARCHAR(120) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_space_booking_wedding_id_idx`(`wedding_id`),
    INDEX `wedding_space_booking_space_id_starts_at_idx`(`space_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_guest_group` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `side` ENUM('PARTNER_A', 'PARTNER_B', 'BOTH') NOT NULL DEFAULT 'BOTH',
    `rsvp_token` VARCHAR(64) NOT NULL,
    `contact_name` VARCHAR(160) NULL,
    `contact_email` VARCHAR(255) NULL,
    `contact_phone` VARCHAR(30) NULL,
    `allowed_plus_ones` INTEGER NOT NULL DEFAULT 0,
    `responded_at` DATETIME(3) NULL,
    `response_note` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_guest_group_rsvp_token_key`(`rsvp_token`),
    INDEX `wedding_guest_group_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_guest` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `group_id` CHAR(36) NOT NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `last_name` VARCHAR(120) NULL,
    `email` VARCHAR(255) NULL,
    `phone` VARCHAR(30) NULL,
    `age_group` ENUM('ADULT', 'CHILD', 'BABY') NOT NULL DEFAULT 'ADULT',
    `is_plus_one` BOOLEAN NOT NULL DEFAULT false,
    `rsvp_status` ENUM('PENDING', 'ATTENDING', 'DECLINED') NOT NULL DEFAULT 'PENDING',
    `responded_at` DATETIME(3) NULL,
    `menu_id` CHAR(36) NULL,
    `dietary_notes` VARCHAR(500) NULL,
    `needs_bus` BOOLEAN NOT NULL DEFAULT false,
    `table_id` CHAR(36) NULL,
    `seat_number` INTEGER NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_guest_wedding_id_rsvp_status_idx`(`wedding_id`, `rsvp_status`),
    INDEX `wedding_guest_group_id_idx`(`group_id`),
    UNIQUE INDEX `wedding_guest_table_id_seat_number_key`(`table_id`, `seat_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_guest_allergen` (
    `guest_id` CHAR(36) NOT NULL,
    `allergen_id` CHAR(36) NOT NULL,

    PRIMARY KEY (`guest_id`, `allergen_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_invitation` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `group_id` CHAR(36) NOT NULL,
    `channel` ENUM('WHATSAPP', 'EMAIL', 'SMS', 'PAPER') NOT NULL,
    `status` ENUM('DRAFT', 'SENT', 'DELIVERED', 'OPENED', 'RESPONDED', 'FAILED') NOT NULL DEFAULT 'DRAFT',
    `is_reminder` BOOLEAN NOT NULL DEFAULT false,
    `recipient` VARCHAR(255) NULL,
    `sent_at` DATETIME(3) NULL,
    `delivered_at` DATETIME(3) NULL,
    `opened_at` DATETIME(3) NULL,
    `notification_delivery_id` CHAR(36) NULL,
    `error_message` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_invitation_wedding_id_status_idx`(`wedding_id`, `status`),
    INDEX `wedding_invitation_group_id_idx`(`group_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_table` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `space_id` CHAR(36) NULL,
    `name` VARCHAR(80) NOT NULL,
    `number` INTEGER NULL,
    `shape` ENUM('ROUND', 'RECTANGULAR', 'IMPERIAL', 'SQUARE') NOT NULL DEFAULT 'ROUND',
    `seats` INTEGER NOT NULL,
    `is_head_table` BOOLEAN NOT NULL DEFAULT false,
    `pos_x` DOUBLE NOT NULL DEFAULT 0,
    `pos_y` DOUBLE NOT NULL DEFAULT 0,
    `rotation` DOUBLE NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_table_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_supplier_category` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `wedding_supplier_category_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_supplier` (
    `id` CHAR(36) NOT NULL,
    `category_id` CHAR(36) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `contact_name` VARCHAR(160) NULL,
    `email` VARCHAR(255) NULL,
    `phone` VARCHAR(30) NULL,
    `website` VARCHAR(255) NULL,
    `tax_id` VARCHAR(20) NULL,
    `notes` TEXT NULL,
    `rating` INTEGER NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_supplier_category_id_idx`(`category_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_budget_item` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `category_id` CHAR(36) NULL,
    `name` VARCHAR(160) NOT NULL,
    `estimated_cents` INTEGER NOT NULL DEFAULT 0,
    `accepted_quote_id` CHAR(36) NULL,
    `voting_open` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_budget_item_accepted_quote_id_key`(`accepted_quote_id`),
    INDEX `wedding_budget_item_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_quote` (
    `id` CHAR(36) NOT NULL,
    `budget_item_id` CHAR(36) NOT NULL,
    `supplier_id` CHAR(36) NULL,
    `title` VARCHAR(160) NOT NULL,
    `amount_cents` INTEGER NOT NULL,
    `includes_vat` BOOLEAN NOT NULL DEFAULT true,
    `status` ENUM('REQUESTED', 'RECEIVED', 'SHORTLISTED', 'ACCEPTED', 'REJECTED') NOT NULL DEFAULT 'RECEIVED',
    `highlights` JSON NULL,
    `valid_until` DATE NULL,
    `file_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_quote_budget_item_id_idx`(`budget_item_id`),
    INDEX `wedding_quote_supplier_id_idx`(`supplier_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_quote_vote` (
    `quote_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `comment` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_quote_vote_user_id_idx`(`user_id`),
    PRIMARY KEY (`quote_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_payment` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `budget_item_id` CHAR(36) NULL,
    `quote_id` CHAR(36) NULL,
    `concept` VARCHAR(200) NOT NULL,
    `amount_cents` INTEGER NOT NULL,
    `due_date` DATE NULL,
    `paid_at` DATETIME(3) NULL,
    `status` ENUM('PENDING', 'PAID', 'OVERDUE', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `payer` VARCHAR(120) NULL,
    `receipt_file_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_payment_wedding_id_status_idx`(`wedding_id`, `status`),
    INDEX `wedding_payment_due_date_idx`(`due_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_task_phase` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `months_before` INTEGER NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_task_phase_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_task` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `phase_id` CHAR(36) NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `responsible` ENUM('PLANNER', 'VENUE', 'COUPLE') NOT NULL,
    `assignee_id` CHAR(36) NULL,
    `status` ENUM('TODO', 'IN_PROGRESS', 'DONE', 'BLOCKED') NOT NULL DEFAULT 'TODO',
    `due_date` DATE NULL,
    `completed_at` DATETIME(3) NULL,
    `visible_to_couple` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_task_wedding_id_status_idx`(`wedding_id`, `status`),
    INDEX `wedding_task_assignee_id_status_idx`(`assignee_id`, `status`),
    INDEX `wedding_task_due_date_idx`(`due_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_timeline_item` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `description` TEXT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NULL,
    `space_id` CHAR(36) NULL,
    `location` VARCHAR(200) NULL,
    `supplier_id` CHAR(36) NULL,
    `quote_id` CHAR(36) NULL,
    `responsible` ENUM('PLANNER', 'VENUE', 'COUPLE') NULL,
    `visible_to_couple` BOOLEAN NOT NULL DEFAULT true,
    `visible_to_guests` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_timeline_item_wedding_id_starts_at_idx`(`wedding_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_document` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `kind` ENUM('CONTRACT', 'ANNEX', 'QUOTE', 'INVOICE', 'MENU', 'FLOOR_PLAN', 'OTHER') NOT NULL DEFAULT 'OTHER',
    `title` VARCHAR(200) NOT NULL,
    `file_id` CHAR(36) NOT NULL,
    `visible_to_couple` BOOLEAN NOT NULL DEFAULT true,
    `visible_to_venue` BOOLEAN NOT NULL DEFAULT false,
    `requires_signature` BOOLEAN NOT NULL DEFAULT false,
    `uploaded_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_document_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_document_signature` (
    `id` CHAR(36) NOT NULL,
    `document_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `status` ENUM('PENDING', 'SIGNED', 'DECLINED') NOT NULL DEFAULT 'PENDING',
    `signed_at` DATETIME(3) NULL,
    `ip_address` VARCHAR(45) NULL,
    `user_agent` VARCHAR(500) NULL,
    `document_hash` VARCHAR(128) NULL,
    `signed_file_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_document_signature_user_id_status_idx`(`user_id`, `status`),
    UNIQUE INDEX `wedding_document_signature_document_id_user_id_key`(`document_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_thread` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NULL,
    `venue_id` CHAR(36) NULL,
    `subject` VARCHAR(200) NULL,
    `includes_venue` BOOLEAN NOT NULL DEFAULT false,
    `includes_couple` BOOLEAN NOT NULL DEFAULT false,
    `last_message_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_thread_wedding_id_last_message_at_idx`(`wedding_id`, `last_message_at`),
    INDEX `wedding_thread_venue_id_last_message_at_idx`(`venue_id`, `last_message_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_message` (
    `id` CHAR(36) NOT NULL,
    `thread_id` CHAR(36) NOT NULL,
    `author_id` CHAR(36) NULL,
    `author_role` ENUM('PLANNER', 'VENUE', 'COUPLE') NOT NULL,
    `body` TEXT NOT NULL,
    `file_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_message_thread_id_created_at_idx`(`thread_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_thread_read` (
    `thread_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `last_read_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`thread_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_pack` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `price_cents` INTEGER NOT NULL,
    `features` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_pack_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_invoice` (
    `id` CHAR(36) NOT NULL,
    `number` VARCHAR(30) NULL,
    `kind` ENUM('COUPLE_PACK', 'VENUE_COMMISSION') NOT NULL,
    `status` ENUM('DRAFT', 'ISSUED', 'PAID', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `wedding_id` CHAR(36) NULL,
    `venue_id` CHAR(36) NULL,
    `pack_id` CHAR(36) NULL,
    `bill_to_name` VARCHAR(200) NOT NULL,
    `bill_to_tax_id` VARCHAR(20) NULL,
    `bill_to_address` VARCHAR(300) NULL,
    `concept` VARCHAR(255) NOT NULL,
    `commission_base_cents` INTEGER NULL,
    `commission_bps` INTEGER NULL,
    `subtotal_cents` INTEGER NOT NULL,
    `vat_bps` INTEGER NOT NULL DEFAULT 2100,
    `vat_cents` INTEGER NOT NULL,
    `total_cents` INTEGER NOT NULL,
    `issued_at` DATETIME(3) NULL,
    `due_date` DATE NULL,
    `paid_at` DATETIME(3) NULL,
    `pdf_file_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_invoice_number_key`(`number`),
    INDEX `wedding_invoice_kind_status_idx`(`kind`, `status`),
    INDEX `wedding_invoice_wedding_id_idx`(`wedding_id`),
    INDEX `wedding_invoice_venue_id_idx`(`venue_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_venue` ADD CONSTRAINT `wedding_venue_municipality_id_fkey` FOREIGN KEY (`municipality_id`) REFERENCES `municipality`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue` ADD CONSTRAINT `wedding_venue_cover_file_id_fkey` FOREIGN KEY (`cover_file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_member` ADD CONSTRAINT `wedding_venue_member_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_member` ADD CONSTRAINT `wedding_venue_member_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_space` ADD CONSTRAINT `wedding_venue_space_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_availability` ADD CONSTRAINT `wedding_venue_availability_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_availability` ADD CONSTRAINT `wedding_venue_availability_space_id_fkey` FOREIGN KEY (`space_id`) REFERENCES `wedding_venue_space`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_availability` ADD CONSTRAINT `wedding_venue_availability_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_staff` ADD CONSTRAINT `wedding_venue_staff_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_staff` ADD CONSTRAINT `wedding_venue_staff_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_staff_assignment` ADD CONSTRAINT `wedding_staff_assignment_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_staff_assignment` ADD CONSTRAINT `wedding_staff_assignment_staff_id_fkey` FOREIGN KEY (`staff_id`) REFERENCES `wedding_venue_staff`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_dish` ADD CONSTRAINT `wedding_dish_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_dish_allergen` ADD CONSTRAINT `wedding_dish_allergen_dish_id_fkey` FOREIGN KEY (`dish_id`) REFERENCES `wedding_dish`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_dish_allergen` ADD CONSTRAINT `wedding_dish_allergen_allergen_id_fkey` FOREIGN KEY (`allergen_id`) REFERENCES `wedding_allergen`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_menu` ADD CONSTRAINT `wedding_menu_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_menu` ADD CONSTRAINT `wedding_menu_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_menu_dish` ADD CONSTRAINT `wedding_menu_dish_menu_id_fkey` FOREIGN KEY (`menu_id`) REFERENCES `wedding_menu`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_menu_dish` ADD CONSTRAINT `wedding_menu_dish_dish_id_fkey` FOREIGN KEY (`dish_id`) REFERENCES `wedding_dish`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding` ADD CONSTRAINT `wedding_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding` ADD CONSTRAINT `wedding_coordinator_id_fkey` FOREIGN KEY (`coordinator_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding` ADD CONSTRAINT `wedding_pack_id_fkey` FOREIGN KEY (`pack_id`) REFERENCES `wedding_pack`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_couple` ADD CONSTRAINT `wedding_couple_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_couple` ADD CONSTRAINT `wedding_couple_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_space_booking` ADD CONSTRAINT `wedding_space_booking_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_space_booking` ADD CONSTRAINT `wedding_space_booking_space_id_fkey` FOREIGN KEY (`space_id`) REFERENCES `wedding_venue_space`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest_group` ADD CONSTRAINT `wedding_guest_group_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest` ADD CONSTRAINT `wedding_guest_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest` ADD CONSTRAINT `wedding_guest_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `wedding_guest_group`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest` ADD CONSTRAINT `wedding_guest_menu_id_fkey` FOREIGN KEY (`menu_id`) REFERENCES `wedding_menu`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest` ADD CONSTRAINT `wedding_guest_table_id_fkey` FOREIGN KEY (`table_id`) REFERENCES `wedding_table`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest_allergen` ADD CONSTRAINT `wedding_guest_allergen_guest_id_fkey` FOREIGN KEY (`guest_id`) REFERENCES `wedding_guest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest_allergen` ADD CONSTRAINT `wedding_guest_allergen_allergen_id_fkey` FOREIGN KEY (`allergen_id`) REFERENCES `wedding_allergen`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_invitation` ADD CONSTRAINT `wedding_invitation_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_invitation` ADD CONSTRAINT `wedding_invitation_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `wedding_guest_group`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_table` ADD CONSTRAINT `wedding_table_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_table` ADD CONSTRAINT `wedding_table_space_id_fkey` FOREIGN KEY (`space_id`) REFERENCES `wedding_venue_space`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_supplier` ADD CONSTRAINT `wedding_supplier_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `wedding_supplier_category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_budget_item` ADD CONSTRAINT `wedding_budget_item_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_budget_item` ADD CONSTRAINT `wedding_budget_item_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `wedding_supplier_category`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_budget_item` ADD CONSTRAINT `wedding_budget_item_accepted_quote_id_fkey` FOREIGN KEY (`accepted_quote_id`) REFERENCES `wedding_quote`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_quote` ADD CONSTRAINT `wedding_quote_budget_item_id_fkey` FOREIGN KEY (`budget_item_id`) REFERENCES `wedding_budget_item`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_quote` ADD CONSTRAINT `wedding_quote_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_quote` ADD CONSTRAINT `wedding_quote_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_quote_vote` ADD CONSTRAINT `wedding_quote_vote_quote_id_fkey` FOREIGN KEY (`quote_id`) REFERENCES `wedding_quote`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_quote_vote` ADD CONSTRAINT `wedding_quote_vote_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_payment` ADD CONSTRAINT `wedding_payment_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_payment` ADD CONSTRAINT `wedding_payment_budget_item_id_fkey` FOREIGN KEY (`budget_item_id`) REFERENCES `wedding_budget_item`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_payment` ADD CONSTRAINT `wedding_payment_quote_id_fkey` FOREIGN KEY (`quote_id`) REFERENCES `wedding_quote`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_payment` ADD CONSTRAINT `wedding_payment_receipt_file_id_fkey` FOREIGN KEY (`receipt_file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_task_phase` ADD CONSTRAINT `wedding_task_phase_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_task` ADD CONSTRAINT `wedding_task_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_task` ADD CONSTRAINT `wedding_task_phase_id_fkey` FOREIGN KEY (`phase_id`) REFERENCES `wedding_task_phase`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_task` ADD CONSTRAINT `wedding_task_assignee_id_fkey` FOREIGN KEY (`assignee_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_timeline_item` ADD CONSTRAINT `wedding_timeline_item_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_timeline_item` ADD CONSTRAINT `wedding_timeline_item_space_id_fkey` FOREIGN KEY (`space_id`) REFERENCES `wedding_venue_space`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_timeline_item` ADD CONSTRAINT `wedding_timeline_item_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_timeline_item` ADD CONSTRAINT `wedding_timeline_item_quote_id_fkey` FOREIGN KEY (`quote_id`) REFERENCES `wedding_quote`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_document` ADD CONSTRAINT `wedding_document_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_document` ADD CONSTRAINT `wedding_document_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `stored_file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_document` ADD CONSTRAINT `wedding_document_uploaded_by_id_fkey` FOREIGN KEY (`uploaded_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_document_signature` ADD CONSTRAINT `wedding_document_signature_document_id_fkey` FOREIGN KEY (`document_id`) REFERENCES `wedding_document`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_document_signature` ADD CONSTRAINT `wedding_document_signature_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_document_signature` ADD CONSTRAINT `wedding_document_signature_signed_file_id_fkey` FOREIGN KEY (`signed_file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_thread` ADD CONSTRAINT `wedding_thread_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_thread` ADD CONSTRAINT `wedding_thread_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_message` ADD CONSTRAINT `wedding_message_thread_id_fkey` FOREIGN KEY (`thread_id`) REFERENCES `wedding_thread`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_message` ADD CONSTRAINT `wedding_message_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_message` ADD CONSTRAINT `wedding_message_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_thread_read` ADD CONSTRAINT `wedding_thread_read_thread_id_fkey` FOREIGN KEY (`thread_id`) REFERENCES `wedding_thread`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_thread_read` ADD CONSTRAINT `wedding_thread_read_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_invoice` ADD CONSTRAINT `wedding_invoice_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_invoice` ADD CONSTRAINT `wedding_invoice_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_invoice` ADD CONSTRAINT `wedding_invoice_pack_id_fkey` FOREIGN KEY (`pack_id`) REFERENCES `wedding_pack`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_invoice` ADD CONSTRAINT `wedding_invoice_pdf_file_id_fkey` FOREIGN KEY (`pdf_file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
