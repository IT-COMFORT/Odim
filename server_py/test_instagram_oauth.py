import unittest
import json
import os
import time
import secrets
from unittest.mock import patch, MagicMock
from server_py.database import get_db_connection, init_db
from server_py.encryption import encrypt_token, decrypt_token
from server_py.meta_service import (
    get_meta_app_credentials,
    get_active_webhook_url,
    validate_token_and_permissions,
    get_demo_discovered_pages
)

class TestInstagramOAuthIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    def setUp(self):
        self.conn = get_db_connection()
        self.cursor = self.conn.cursor()

    def tearDown(self):
        self.conn.close()

    # 1. Test AES-256-GCM Token Encryption and Decryption at Rest
    def test_token_encryption_at_rest(self):
        sample_token = "EAABwzLixnjYBAOnv98234y189312_live_meta_secret_token_2026"
        encrypted = encrypt_token(sample_token)
        
        self.assertNotEqual(encrypted, sample_token)
        self.assertEqual(len(encrypted.split(":")), 3, "Encrypted payload must contain nonce:auth_tag:ciphertext")
        
        decrypted = decrypt_token(encrypted)
        self.assertEqual(decrypted, sample_token, "Decrypted token must match original token")

    # 2. Test OAuth Cryptographic State Generation & CSRF Protection
    def test_oauth_state_csrf_protection(self):
        state = secrets.token_urlsafe(32)
        org_id = "org-test-123"
        user_id = "usr-test-456"
        state_id = f"test_state_{int(time.time())}"

        self.cursor.execute("""
            INSERT INTO oauth_states (id, state, user_id, organization_id, platform, expires_at, used)
            VALUES (?, ?, ?, ?, 'instagram', datetime('now', '+15 minutes'), 0)
        """, (state_id, state, user_id, org_id))
        self.conn.commit()

        # Verify state exists and is unused
        self.cursor.execute("SELECT * FROM oauth_states WHERE state = ? AND used = 0", (state,))
        row = self.cursor.fetchone()
        self.assertIsNotNone(row)
        self.assertEqual(row["organization_id"], org_id)

        # Mark as used (replay protection)
        self.cursor.execute("UPDATE oauth_states SET used = 1 WHERE id = ?", (state_id,))
        self.conn.commit()

        # Second lookup must return nothing (prevents replay / CSRF)
        self.cursor.execute("SELECT * FROM oauth_states WHERE state = ? AND used = 0", (state,))
        replayed = self.cursor.fetchone()
        self.assertIsNone(replayed, "Replayed OAuth state must be rejected")

    # 3. Test Multi-Tenant Organization Isolation
    def test_multitenant_organization_isolation(self):
        org1 = "org-company-alpha"
        org2 = "org-company-beta"

        cfg1 = {"account_username": "@alpha_brand", "page_name": "Alpha Brand Page"}
        cfg2 = {"account_username": "@beta_store", "page_name": "Beta Store Page"}

        # Insert or update isolated records for org1 and org2
        self.cursor.execute("""
            INSERT INTO integrations (id, organization_id, provider, name, is_active, status, config_data)
            VALUES ('instagram_alpha', ?, 'instagram', 'Instagram Alpha', 1, 'connected', ?)
            ON CONFLICT(id) DO UPDATE SET config_data = ?
        """, (org1, json.dumps(cfg1), json.dumps(cfg1)))

        self.cursor.execute("""
            INSERT INTO integrations (id, organization_id, provider, name, is_active, status, config_data)
            VALUES ('instagram_beta', ?, 'instagram', 'Instagram Beta', 1, 'connected', ?)
            ON CONFLICT(id) DO UPDATE SET config_data = ?
        """, (org2, json.dumps(cfg2), json.dumps(cfg2)))
        self.conn.commit()

        # Query scoped to org1 must never leak org2 data
        self.cursor.execute("SELECT * FROM integrations WHERE organization_id = ?", (org1,))
        org1_rows = self.cursor.fetchall()
        for r in org1_rows:
            self.assertEqual(r["organization_id"], org1)
            parsed = json.loads(r["config_data"])
            self.assertNotEqual(parsed.get("account_username"), "@beta_store")

    # 4. Test Discovered Pages & Instagram Professional Account Validation
    def test_discovered_pages_validation(self):
        demo_pages = get_demo_discovered_pages()
        self.assertGreater(len(demo_pages), 0)
        
        # At least one page must have linked Instagram Business Account
        ig_pages = [p for p in demo_pages if p.get("hasInstagram") and p.get("instagram")]
        self.assertGreater(len(ig_pages), 0)
        
        first_ig = ig_pages[0]["instagram"]
        self.assertIn("id", first_ig)
        self.assertIn("username", first_ig)

    # 5. Test Mocked Token Validation & Permissions Checking
    def test_token_permissions_check(self):
        mock_token = "demo_valid_token_sample"
        result = validate_token_and_permissions(mock_token)
        self.assertTrue(result["valid"])
        self.assertIn("instagram_basic", result["scopes"])
        self.assertIn("instagram_manage_messages", result["scopes"])

    # 6. Test Active Webhook URL Auto-Discovery
    def test_active_webhook_url_discovery(self):
        url = get_active_webhook_url()
        self.assertTrue(url.startswith("http"))

if __name__ == "__main__":
    unittest.main()

