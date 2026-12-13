import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_TMP_DIR.name, 'test_signal.db').as_posix()}"
os.environ["UPLOAD_DIR"] = str(Path(_TMP_DIR.name, "uploads"))
os.environ["MOCK_OTP"] = "123456"

from app.database import engine  # noqa: E402
from app.main import app  # noqa: E402


class SignalCloneAPITest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._ctx = TestClient(app)
        cls.client = cls._ctx.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls._ctx.__exit__(None, None, None)
        engine.dispose()

    def _login(self, identifier: str, password: str | None = None) -> tuple[str, dict]:
        payload: dict = {"identifier": identifier, "otp": "123456"}
        if password is not None:
            payload["password"] = password
        res = self.client.post("/api/auth/login", json=payload)
        self.assertEqual(res.status_code, 200, res.text)
        data = res.json()
        return data["token"], data["user"]

    @staticmethod
    def _headers(token: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {token}"}

    def test_01_health_and_seed(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()["ok"])

        token_alice, alice = self._login("alice", password="password123")
        self.assertEqual(alice["username"], "alice")

        convs = self.client.get("/api/conversations", headers=self._headers(token_alice))
        self.assertEqual(convs.status_code, 200)
        items = convs.json()
        groups = [c for c in items if c["type"] == "group"]
        directs = [c for c in items if c["type"] == "direct"]
        self.assertGreaterEqual(len(groups), 2)
        self.assertGreaterEqual(len(directs), 4)

    def test_02_register_verify_password_and_duplicates(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "username": "frank_test",
                "display_name": "Frank Tester",
                "password": "secretpassword",
            },
        )
        self.assertEqual(reg.status_code, 200)
        self.assertTrue(reg.json()["otp_required"])

        bad_otp = self.client.post(
            "/api/auth/verify",
            json={
                "identifier": "frank_test",
                "username": "frank_test",
                "display_name": "Frank Tester",
                "password": "secretpassword",
                "otp": "000000",
            },
        )
        self.assertEqual(bad_otp.status_code, 400)

        ok = self.client.post(
            "/api/auth/verify",
            json={
                "identifier": "frank_test",
                "username": "frank_test",
                "display_name": "Frank Tester",
                "password": "secretpassword",
                "otp": "123456",
            },
        )
        self.assertEqual(ok.status_code, 201)
        token = ok.json()["token"]

        dup = self.client.post(
            "/api/auth/register",
            json={"username": "frank_test", "display_name": "Another Frank"},
        )
        self.assertEqual(dup.status_code, 400)

        bad_pw = self.client.post(
            "/api/auth/login",
            json={"identifier": "frank_test", "otp": "123456", "password": "wrongpassword"},
        )
        self.assertEqual(bad_pw.status_code, 401)

        me = self.client.get("/api/auth/me", headers=self._headers(token))
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["username"], "frank_test")

        out = self.client.post("/api/auth/logout", headers=self._headers(token))
        self.assertEqual(out.status_code, 200)
        after_logout = self.client.get("/api/auth/me", headers=self._headers(token))
        self.assertEqual(after_logout.status_code, 401)

    def test_03_contacts_and_direct_chat_no_duplicates(self):
        token_bob, bob = self._login("+15550000002")
        token_eve, eve = self._login("eve")

        search = self.client.get("/api/users/search?q=eve", headers=self._headers(token_bob))
        self.assertEqual(search.status_code, 200)
        self.assertTrue(any(u["username"] == "eve" for u in search.json()))

        add = self.client.post("/api/contacts", json={"username": "eve"}, headers=self._headers(token_bob))
        self.assertEqual(add.status_code, 200)
        contacts = self.client.get("/api/contacts", headers=self._headers(token_bob)).json()
        self.assertTrue(any(c["id"] == eve["id"] for c in contacts))

        c1 = self.client.post(
            "/api/conversations/direct",
            json={"user_id": eve["id"]},
            headers=self._headers(token_bob),
        ).json()
        c2 = self.client.post(
            "/api/conversations/direct",
            json={"user_id": bob["id"]},
            headers=self._headers(token_eve),
        ).json()
        self.assertEqual(c1["id"], c2["id"])

        rem = self.client.delete(f"/api/contacts/{eve['id']}", headers=self._headers(token_bob))
        self.assertEqual(rem.status_code, 200)

    def test_04_realtime_websocket_and_message_lifecycle(self):
        token_alice, _ = self._login("alice")
        token_bob, bob = self._login("bob")

        conv = self.client.post(
            "/api/conversations/direct",
            json={"user_id": bob["id"]},
            headers=self._headers(token_alice),
        ).json()
        conv_id = conv["id"]

        with self.client.websocket_connect(f"/ws?token={token_bob}") as ws_bob:
            sent = self.client.post(
                f"/api/conversations/{conv_id}/messages",
                json={"body": "Hello Bob via WS!"},
                headers=self._headers(token_alice),
            )
            self.assertEqual(sent.status_code, 200)
            msg = sent.json()
            self.assertEqual(msg["body"], "Hello Bob via WS!")
            self.assertEqual(msg["status"], "delivered")

            received_new = False
            for _ in range(5):
                ev = ws_bob.receive_json()
                if ev.get("type") == "message.new" and ev["message"]["id"] == msg["id"]:
                    received_new = True
                    break
            self.assertTrue(received_new)

            forbidden_edit = self.client.patch(
                f"/api/messages/{msg['id']}",
                json={"body": "Hacked"},
                headers=self._headers(token_bob),
            )
            self.assertEqual(forbidden_edit.status_code, 403)

            edited = self.client.patch(
                f"/api/messages/{msg['id']}",
                json={"body": "Hello Bob (edited)!"},
                headers=self._headers(token_alice),
            )
            self.assertEqual(edited.status_code, 200)
            self.assertEqual(edited.json()["body"], "Hello Bob (edited)!")
            self.assertIsNotNone(edited.json()["edited_at"])

            react = self.client.post(
                f"/api/messages/{msg['id']}/react",
                json={"emoji": "❤️"},
                headers=self._headers(token_bob),
            )
            self.assertEqual(react.status_code, 200)
            self.assertEqual(react.json()["reactions"][0]["emoji"], "❤️")

            self.client.post(f"/api/conversations/{conv_id}/read", headers=self._headers(token_bob))
            page = self.client.get(
                f"/api/conversations/{conv_id}/messages",
                headers=self._headers(token_alice),
            ).json()
            target = next(m for m in page["messages"] if m["id"] == msg["id"])
            self.assertEqual(target["status"], "read")

            deleted = self.client.delete(
                f"/api/messages/{msg['id']}",
                headers=self._headers(token_alice),
            )
            self.assertEqual(deleted.status_code, 200)
            self.assertIsNotNone(deleted.json()["deleted_at"])

    def test_05_group_admin_permissions_and_attachments(self):
        token_alice, _ = self._login("alice")
        token_bob, bob = self._login("bob")
        _, charlie = self._login("charlie")
        _, eve = self._login("eve")
        token_david, _ = self._login("david")

        grp = self.client.post(
            "/api/conversations/group",
            json={
                "name": "QA Group",
                "description": "Test group",
                "member_ids": [bob["id"], charlie["id"]],
            },
            headers=self._headers(token_alice),
        )
        self.assertEqual(grp.status_code, 200)
        grp_id = grp.json()["id"]

        non_admin_add = self.client.post(
            f"/api/conversations/{grp_id}/members",
            json={"member_ids": [eve["id"]]},
            headers=self._headers(token_bob),
        )
        self.assertEqual(non_admin_add.status_code, 403)

        non_admin_edit = self.client.patch(
            f"/api/conversations/{grp_id}",
            json={"name": "Hijacked"},
            headers=self._headers(token_bob),
        )
        self.assertEqual(non_admin_edit.status_code, 403)

        admin_add = self.client.post(
            f"/api/conversations/{grp_id}/members",
            json={"member_ids": [eve["id"]]},
            headers=self._headers(token_alice),
        )
        self.assertEqual(admin_add.status_code, 200)
        self.assertEqual(len(admin_add.json()["members"]), 4)

        att_res = self.client.post(
            "/api/attachments",
            data={"conversation_id": str(grp_id)},
            files={"file": ("notes.txt", b"hello attachment content", "text/plain")},
            headers=self._headers(token_alice),
        )
        self.assertEqual(att_res.status_code, 200)
        att = att_res.json()
        self.assertEqual(att["original_filename"], "notes.txt")

        bad_att = self.client.post(
            "/api/attachments",
            data={"conversation_id": str(grp_id)},
            files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
            headers=self._headers(token_alice),
        )
        self.assertEqual(bad_att.status_code, 400)

        msg_att = self.client.post(
            f"/api/conversations/{grp_id}/messages",
            json={"body": "See notes", "message_type": "file", "attachment_id": att["id"]},
            headers=self._headers(token_alice),
        )
        self.assertEqual(msg_att.status_code, 200)

        dl_ok = self.client.get(att["url"], headers=self._headers(token_bob))
        self.assertEqual(dl_ok.status_code, 200)
        self.assertEqual(dl_ok.content, b"hello attachment content")

        dl_forbidden = self.client.get(att["url"], headers=self._headers(token_david))
        self.assertEqual(dl_forbidden.status_code, 403)

    def test_06_settings_disappearing_and_archive(self):
        token_alice, _ = self._login("alice")
        s1 = self.client.patch(
            "/api/settings",
            json={"theme": "light", "enter_to_send": False},
            headers=self._headers(token_alice),
        )
        self.assertEqual(s1.status_code, 200)
        self.assertEqual(s1.json()["theme"], "light")
        self.assertFalse(s1.json()["enter_to_send"])

        s2 = self.client.get("/api/settings", headers=self._headers(token_alice))
        self.assertEqual(s2.json()["theme"], "light")
        self.client.patch(
            "/api/settings",
            json={"theme": "dark", "enter_to_send": True},
            headers=self._headers(token_alice),
        )

    def test_07_disappearing_pagination_and_archive_pin(self):
        token_alice, _ = self._login("alice")
        _, charlie = self._login("charlie")
        conv = self.client.post(
            "/api/conversations/direct",
            json={"user_id": charlie["id"]},
            headers=self._headers(token_alice),
        ).json()
        cid = conv["id"]

        # Send 4 messages and verify pagination with limit=2
        for i in range(4):
            res = self.client.post(
                f"/api/conversations/{cid}/messages",
                json={"body": f"Page test {i}"},
                headers=self._headers(token_alice),
            )
            self.assertEqual(res.status_code, 200)

        p1 = self.client.get(
            f"/api/conversations/{cid}/messages?limit=2",
            headers=self._headers(token_alice),
        ).json()
        self.assertEqual(len(p1["messages"]), 2)
        self.assertTrue(p1["has_more"])
        self.assertIsNotNone(p1["next_cursor"])

        p2 = self.client.get(
            f"/api/conversations/{cid}/messages?limit=2&before_id={p1['next_cursor']}",
            headers=self._headers(token_alice),
        ).json()
        self.assertEqual(len(p2["messages"]), 2)
        self.assertTrue(all(m["id"] < p1["next_cursor"] for m in p2["messages"]))

        # Disappearing messages setting updates conversation
        dis = self.client.patch(
            f"/api/conversations/{cid}/disappearing",
            json={"disappearing_seconds": 30},
            headers=self._headers(token_alice),
        )
        self.assertEqual(dis.status_code, 200)
        self.assertEqual(dis.json()["disappearing_seconds"], 30)

        exp_msg = self.client.post(
            f"/api/conversations/{cid}/messages",
            json={"body": "This expires in 30s"},
            headers=self._headers(token_alice),
        ).json()
        self.assertIsNotNone(exp_msg["expires_at"])

        # Archive & unarchive + mark unread + Note to Self
        arch = self.client.post(f"/api/conversations/{cid}/archive", headers=self._headers(token_alice))
        self.assertTrue(arch.json()["is_archived"])
        archived_list = self.client.get(
            "/api/conversations?archived=true",
            headers=self._headers(token_alice),
        ).json()
        self.assertTrue(any(c["id"] == cid for c in archived_list))
        unarch = self.client.post(f"/api/conversations/{cid}/archive", headers=self._headers(token_alice))
        self.assertFalse(unarch.json()["is_archived"])

        # Mark unread
        _, charlie = self._login("charlie")
        token_charlie, _ = self._login("charlie")
        self.client.post(
            f"/api/conversations/{cid}/messages",
            json={"body": "Unread check"},
            headers=self._headers(token_charlie),
        )
        self.client.post(f"/api/conversations/{cid}/read", headers=self._headers(token_alice))
        unread_res = self.client.post(f"/api/conversations/{cid}/unread", headers=self._headers(token_alice))
        self.assertEqual(unread_res.status_code, 200)
        self.assertGreaterEqual(unread_res.json()["unread_count"], 1)

        # Note to Self
        _, alice = self._login("alice")
        note = self.client.post(
            "/api/conversations/direct",
            json={"user_id": alice["id"]},
            headers=self._headers(token_alice),
        )
        self.assertEqual(note.status_code, 200)
        self.assertEqual(note.json()["title"], "Note to Self")

    def test_08_muskan_auto_reply_only_and_requests_blocks_account(self):
        # Register a fresh user to verify Muskan + pending request + change phone + delete account
        reg = self.client.post(
            "/api/auth/verify",
            json={
                "identifier": "neha_test",
                "username": "neha_test",
                "display_name": "Neha Sharma",
                "phone": "+919988776655",
                "otp": "123456",
            },
        )
        self.assertEqual(reg.status_code, 201)
        token_neha = reg.json()["token"]

        # Verify change phone number
        cp = self.client.patch(
            "/api/auth/phone",
            json={"new_phone": "+91 99887 76600", "otp": "123456"},
            headers=self._headers(token_neha),
        )
        self.assertEqual(cp.status_code, 200)
        self.assertEqual(cp.json()["phone"], "+919988776600")

        # Verify Muskan chat & pending request exist
        convs = self.client.get("/api/conversations", headers=self._headers(token_neha)).json()
        muskan_conv = next(c for c in convs if c["title"] == "Muskan")
        pending_conv = next(c for c in convs if c["request_status"] == "pending")

        # Accept pending message request
        acc = self.client.post(
            f"/api/conversations/{pending_conv['id']}/accept",
            headers=self._headers(token_neha),
        )
        self.assertEqual(acc.status_code, 200)
        self.assertEqual(acc.json()["request_status"], "accepted")

        # Test Muskan auto-replies via WebSocket
        with self.client.websocket_connect(f"/ws?token={token_neha}") as ws_neha:
            self.client.post(
                f"/api/conversations/{muskan_conv['id']}/messages",
                json={"body": "hello"},
                headers=self._headers(token_neha),
            )
            got_hii = False
            for _ in range(8):
                ev = ws_neha.receive_json()
                if ev.get("type") == "message.new" and ev["message"]["body"] == "Hii":
                    got_hii = True
                    break
            self.assertTrue(got_hii)

            self.client.post(
                f"/api/conversations/{muskan_conv['id']}/messages",
                json={"body": "whats up"},
                headers=self._headers(token_neha),
            )
            got_all_good = False
            for _ in range(8):
                ev = ws_neha.receive_json()
                if ev.get("type") == "message.new" and ev["message"]["body"] == "All good":
                    got_all_good = True
                    break
            self.assertTrue(got_all_good)

            self.client.post(
                f"/api/conversations/{muskan_conv['id']}/messages",
                json={"body": "meet me at 7 pm"},
                headers=self._headers(token_neha),
            )
            got_done = False
            for _ in range(8):
                ev = ws_neha.receive_json()
                if ev.get("type") == "message.new" and ev["message"]["body"] == "Done":
                    got_done = True
                    break
            self.assertTrue(got_done)

        # Verify Muskan replies persisted in DB
        m_page = self.client.get(
            f"/api/conversations/{muskan_conv['id']}/messages",
            headers=self._headers(token_neha),
        ).json()
        bodies = [m["body"] for m in m_page["messages"]]
        self.assertIn("Hii", bodies)
        self.assertIn("All good", bodies)
        self.assertIn("Done", bodies)

        # Verify non-Muskan contact does NOT auto-reply
        _, bob = self._login("bob")
        bob_conv = self.client.post(
            "/api/conversations/direct",
            json={"user_id": bob["id"]},
            headers=self._headers(token_neha),
        ).json()
        self.client.post(
            f"/api/conversations/{bob_conv['id']}/messages",
            json={"body": "hello"},
            headers=self._headers(token_neha),
        )
        bob_msgs = self.client.get(
            f"/api/conversations/{bob_conv['id']}/messages",
            headers=self._headers(token_neha),
        ).json()["messages"]
        self.assertEqual(len(bob_msgs), 1)

        # Nickname, block, unblock, report spam
        nick = self.client.patch(
            f"/api/contacts/{bob['id']}/nickname",
            json={"nickname": "Bobby"},
            headers=self._headers(token_neha),
        )
        self.assertEqual(nick.json()["nickname"], "Bobby")
        blk = self.client.post(f"/api/contacts/{bob['id']}/block", headers=self._headers(token_neha))
        self.assertTrue(blk.json()["blocked"])
        blocked_send = self.client.post(
            f"/api/conversations/{bob_conv['id']}/messages",
            json={"body": "blocked test"},
            headers=self._headers(token_neha),
        )
        self.assertEqual(blocked_send.status_code, 403)
        self.client.delete(f"/api/contacts/{bob['id']}/block", headers=self._headers(token_neha))
        rep = self.client.post(
            "/api/contacts/report",
            json={"target_user_id": bob["id"], "conversation_id": bob_conv["id"], "reason": "Spam", "block": False},
            headers=self._headers(token_neha),
        )
        self.assertTrue(rep.json()["reported"])

        # Delete account
        del_acc = self.client.delete("/api/auth/me", headers=self._headers(token_neha))
        self.assertEqual(del_acc.status_code, 200)
        after_del = self.client.get("/api/auth/me", headers=self._headers(token_neha))
        self.assertEqual(after_del.status_code, 401)


if __name__ == "__main__":
    unittest.main()
