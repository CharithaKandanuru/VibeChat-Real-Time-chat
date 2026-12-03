CREATE TABLE IF NOT EXISTS privacy_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  online_status_visibility ENUM('everyone', 'contacts', 'nobody') NOT NULL DEFAULT 'contacts',
  last_seen_visibility ENUM('everyone', 'contacts', 'nobody') NOT NULL DEFAULT 'contacts',
  profile_visibility ENUM('everyone', 'contacts', 'nobody') NOT NULL DEFAULT 'everyone',
  contact_request_visibility ENUM('everyone', 'contacts') NOT NULL DEFAULT 'everyone',
  typing_visibility ENUM('everyone', 'contacts', 'nobody') NOT NULL DEFAULT 'contacts',
  read_receipts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_privacy_settings_user_id (user_id),
  CONSTRAINT fk_privacy_settings_user_id
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
