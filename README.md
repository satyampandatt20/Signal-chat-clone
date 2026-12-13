# Signal Clone — Secure Messaging Platform (SDE Fullstack Assignment)

A full-stack, real-time messaging platform modeled closely after **Signal Desktop**. Users can register and sign in (with mocked OTP verification and optional PBKDF2-SHA256 passwords), manage contacts, hold one-on-one and group conversations over WebSockets, share image and file attachments, react with emojis, reply to messages, edit/delete messages, and configure disappearing message timers and UI themes.

> **Disclaimer on Encryption & Placeholder Sections:** Real Signal-grade cryptographic key exchange (X3DH / Double Ratchet) is **not** implemented. All encryption banners, safety numbers, Voice/Video calls, Stories, and Linked Devices are simulated or marked **Coming Soon**, as specified in the assignment brief.

---

## 1. Project Overview

This application recreates Signal Desktop's three-column messaging experience:
- **Navigation Rail**: Quick switching between Chats (with unread counter badge), Contacts, Archived Chats, Stories (Coming Soon), Linked Devices (Coming Soon), Theme toggle, and Settings.
- **Conversation & Contact List**: Searchable, filterable (`All`, `Unread`, `Groups`), sorted by pinned status and latest activity, with online presence dots, delivery/read checkmarks, and unread counters.
- **Chat Window & Info Drawer**: Real-time messaging via FastAPI WebSockets, typing indicators, quoted replies, emoji reactions, context menus, image lightbox previews, file attachment downloads, disappearing messages, and an inline contact/group info drawer.

---

## 2. Features

### Authentication & Onboarding
- Register using **username** and/or **phone number**, **display name**, optional **password**, and **avatar color / photo upload**.
- Mocked OTP verification (configurable via `MOCK_OTP`, default `123456`).
- Login using **phone or username** + OTP (and password check when set).
- Persistent token sessions stored in SQLite (`sessions`) with expiration and logout revocation.
- Duplicate username/phone prevention and clear validation errors.

### Contacts & Navigation
- Search global user directory by name, `@username`, or phone number.
- Add and remove contacts persisted in SQLite (`contacts`).
- View contact profiles, online presence, and last-seen timestamps.
- Start 1-on-1 conversations without creating duplicate direct threads.
- Pin, mute, and archive/unarchive conversations.

### Real-Time One-on-One & Group Messaging
- Instant message delivery via FastAPI WebSockets (`/ws?token=...`).
- Automatic WebSocket reconnection with exponential backoff and missed-state resync.
- Message persistence in SQLite (`messages`, `message_receipts`).
- Message status lifecycle: `sending` → `sent` (✓) → `delivered` (✓✓) → `read` (blue ✓✓).
- Live typing indicators and online/offline presence broadcasts.
- Paginated message history (`Load earlier messages` cursor pagination) and date separators.
- Group creation (name, description, color, multi-member selection), admin role promotion/demotion, member add/remove, group metadata editing, and leave group.

### Message Actions, Attachments & Settings
- Quoted reply previews (click to jump to original message).
- Emoji reactions (toggleable pills) and quick emoji picker in composer.
- Edit own messages (`edited` indicator) and delete own messages (`This message was deleted`).
- Image attachments (inline preview + lightbox) and file attachments (card + authorized download), validated by extension, MIME type, and size (10 MB limit) without exposing server paths.
- Functional per-conversation disappearing message timers (`Off`, `30s`, `5m`, `1h`, `24h`).
- Persisted user settings: Light / Dark / System theme, Enter-to-send, notification toggles, read receipts, and typing indicator preferences.

### Coming Soon Placeholders
- Voice Calls, Video Calls, Stories, Linked Devices, and Simulated Safety Numbers.

---

## 3. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend | Python 3.11+, FastAPI, Pydantic v2, Uvicorn |
| Real-Time | FastAPI WebSockets with per-user connection hub |
| Database | SQLite with SQLAlchemy 2.0 ORM (`PRAGMA foreign_keys=ON`, WAL mode) |
| Auth & Security | PBKDF2-SHA256 password hashing, opaque bearer session tokens |

---

## 4. Architecture Overview

```text
┌──────────────────────────────────────────────────────────┐
│                 Browser (Next.js App)                    │
│  Onboarding · Nav Rail · Chats/Contacts · ChatPane/Info  │
└──────────────┬───────────────────────────┬───────────────┘
               │ REST (JSON / Multipart)   │ WebSocket (/ws?token=...)
               ▼                           ▼
┌──────────────────────────────────────────────────────────┐
│                  FastAPI Backend (/api)                  │
│  Routers: auth · users · contacts · conversations ·      │
│           messages · attachments · settings · ws         │
│  Services & ConnectionManager (presence, typing, fanout) │
└──────────────────────────┬───────────────────────────────┘
                           │ SQLAlchemy ORM
                           ▼
┌──────────────────────────────────────────────────────────┐
│            SQLite Database + Safe Upload Store           │
│     signal_clone.db (11 relational tables) + uploads/    │
└──────────────────────────────────────────────────────────┘
```

---

## 5. Project Folder Structure

```text
Signal clone/
├── .env.example
├── render.yaml
├── README.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── tests/
│   │   └── test_api.py
│   └── app/
│       ├── __init__.py
│       ├── config.py          # Environment variables & paths
│       ├── database.py        # SQLAlchemy engine & SQLite pragmas
│       ├── models.py          # 11 relational ORM models
│       ├── migrations.py      # Idempotent schema & column migrations
│       ├── schemas.py         # Pydantic v2 request/response validation
│       ├── auth.py            # PBKDF2 password hashing & bearer sessions
│       ├── realtime.py        # WebSocket ConnectionManager
│       ├── services.py        # Domain logic, serialization & receipts
│       ├── seed.py            # Idempotent demo users, chats & groups
│       ├── ws.py              # Authenticated /ws endpoint
│       ├── main.py            # FastAPI entrypoint & CORS
│       └── routers/
│           ├── auth.py
│           ├── users.py
│           ├── settings.py
│           ├── contacts.py
│           ├── conversations.py
│           ├── messages.py
│           └── attachments.py
└── frontend/
    ├── .env.example
    ├── .env.local
    ├── vercel.json
    ├── package.json
    ├── next.config.ts
    └── src/
        ├── app/
        │   ├── globals.css
        │   ├── layout.tsx
        │   └── page.tsx
        ├── lib/
        │   ├── api.ts         # Typed REST & authorized blob client
        │   └── types.ts       # TypeScript domain models
        └── components/
            ├── AuthImage.tsx
            ├── Avatar.tsx
            ├── ChatApp.tsx
            ├── ChatPane.tsx
            ├── ComingSoonModal.tsx
            ├── ContactsView.tsx
            ├── ConversationList.tsx
            ├── GroupModal.tsx
            ├── Icons.tsx
            ├── InfoPanel.tsx
            ├── MessageBubble.tsx
            ├── Modal.tsx
            ├── NewChatModal.tsx
            ├── Onboarding.tsx
            ├── SettingsModal.tsx
            ├── SidebarNav.tsx
            └── Toast.tsx
```

---

## 6. Installation & Local Setup

### Prerequisites
- **Node.js** 20+ and **npm**
- **Python** 3.11+ and **pip**

### Backend Setup

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # Optional; sensible defaults are built in
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

On startup, FastAPI automatically initializes the SQLite schema, runs idempotent migrations, and seeds demo accounts and conversations.

### Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env.local   # Already configured for http://localhost:8000
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 7. Environment Variable Configuration

### Backend (`backend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///.../backend/signal_clone.db` | SQLAlchemy database connection string |
| `SECRET_KEY` | `dev-signal-clone-secret-change-in-production` | Application secret key (override in production) |
| `MOCK_OTP` | `123456` | Fixed development OTP for login/registration |
| `SESSION_TTL_DAYS` | `30` | Session token expiration window in days |
| `MAX_UPLOAD_BYTES` | `10485760` | Maximum attachment upload size in bytes (10 MB) |
| `UPLOAD_DIR` | `./uploads` | Directory for uploaded attachments & avatars |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed frontend origins |

### Frontend (`frontend/.env.local`)

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Public URL of the FastAPI backend |

---

## 8. Database Schema

SQLite relational schema (11 tables with foreign keys, unique constraints, and indexes):

1. `users` (`id`, `username` [UQ], `phone` [UQ, nullable], `display_name`, `avatar_color`, `avatar_url`, `about`, `password_hash`, `last_seen`, `created_at`, `updated_at`)
2. `sessions` (`id`, `token` [UQ], `user_id` → `users.id`, `device_name`, `created_at`, `expires_at`)
3. `contacts` (`id`, `owner_id` → `users.id`, `contact_id` → `users.id`, `nickname`, `created_at`; UQ `(owner_id, contact_id)`)
4. `conversations` (`id`, `type` [`direct`|`group`], `name`, `description`, `avatar_color`, `avatar_url`, `created_by` → `users.id`, `disappearing_seconds`, `created_at`, `updated_at`)
5. `conversation_members` (`id`, `conversation_id` → `conversations.id`, `user_id` → `users.id`, `role` [`admin`|`member`], `last_read_at`, `is_archived`, `is_muted`, `is_pinned`, `joined_at`; UQ `(conversation_id, user_id)`)
6. `attachments` (`id`, `uploader_id` → `users.id`, `conversation_id` → `conversations.id`, `original_filename`, `stored_filename` [UQ], `content_type`, `file_size`, `is_image`, `created_at`)
7. `messages` (`id`, `conversation_id` → `conversations.id`, `sender_id` → `users.id`, `body`, `message_type` [`text`|`image`|`file`|`system`], `image_data`, `attachment_id` → `attachments.id`, `reply_to_id` → `messages.id`, `edited_at`, `deleted_at`, `created_at`, `expires_at`; IDX `(conversation_id, created_at)`)
8. `message_receipts` (`id`, `message_id` → `messages.id`, `user_id` → `users.id`, `delivered_at`, `read_at`; UQ `(message_id, user_id)`)
9. `message_reactions` (`id`, `message_id` → `messages.id`, `user_id` → `users.id`, `emoji`, `created_at`; UQ `(message_id, user_id)`)
10. `user_settings` (`id`, `user_id` → `users.id` [UQ], `theme`, `notifications_enabled`, `sound_enabled`, `message_preview`, `read_receipts_enabled`, `typing_indicators_enabled`, `enter_to_send`, `default_disappearing_seconds`, `updated_at`)
11. `disappearing_message_settings` (`id`, `conversation_id` → `conversations.id` [UQ], `duration_seconds`, `updated_by` → `users.id`, `updated_at`)

---

## 9. API Endpoint Documentation

All authenticated endpoints expect `Authorization: Bearer <token>`.

### Authentication & Users
| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Validate registration input and return mock OTP challenge |
| `POST` | `/api/auth/verify` | Verify OTP, create user (if new), issue session token |
| `POST` | `/api/auth/login` | Authenticate via phone/username + OTP (and password if provided) |
| `GET` | `/api/auth/me` | Fetch current authenticated user profile |
| `POST` | `/api/auth/logout` | Revoke current session token |
| `GET` | `/api/users/search?q=` | Search users by username, phone, or display name |
| `PATCH` | `/api/users/me` | Update display name, about, avatar color |
| `POST` | `/api/users/me/avatar` | Upload profile avatar image (`multipart/form-data`) |
| `GET` | `/api/users/avatars/{filename}` | Serve uploaded avatar image |
| `GET` | `/api/users/{user_id}` | Fetch public profile for a user |

### Settings & Contacts
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/settings` | Get current user settings |
| `PATCH` | `/api/settings` | Update theme, notification, and privacy preferences |
| `GET` | `/api/contacts` | List saved contacts |
| `POST` | `/api/contacts` | Add contact by phone, username, or `user_id` |
| `DELETE` | `/api/contacts/{contact_id}` | Remove a contact |

### Conversations & Groups
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/conversations?archived=false\|true\|all` | List conversations sorted by pin + recent activity |
| `POST` | `/api/conversations/direct` | Get existing or create 1-on-1 conversation |
| `POST` | `/api/conversations/group` | Create a new group conversation |
| `GET` | `/api/conversations/{id}` | Get conversation details & members |
| `PATCH` | `/api/conversations/{id}` | Update group name, description, or color (admin only) |
| `POST` | `/api/conversations/{id}/read` | Mark messages read and emit read receipts |
| `POST` | `/api/conversations/{id}/archive` | Toggle archive state |
| `POST` | `/api/conversations/{id}/pin` | Toggle pin state |
| `POST` | `/api/conversations/{id}/mute` | Toggle mute state |
| `POST` | `/api/conversations/{id}/members` | Add group members (admin only) |
| `PATCH` | `/api/conversations/{id}/members/{uid}/role` | Promote/demote member role (admin only) |
| `DELETE` | `/api/conversations/{id}/members/{uid}` | Remove member (admin) or leave group (self) |
| `PATCH` | `/api/conversations/{id}/disappearing` | Update disappearing message timer |

### Messages & Attachments
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/conversations/{id}/messages?limit=60&before_id=` | Paginated message history |
| `POST` | `/api/conversations/{id}/messages` | Send text, image, or file message |
| `PATCH` | `/api/messages/{id}` | Edit own text message |
| `DELETE` | `/api/messages/{id}` | Soft-delete own message |
| `POST` | `/api/messages/{id}/react` | Toggle emoji reaction |
| `POST` | `/api/messages/{id}/receipt` | Update delivery/read receipt |
| `POST` | `/api/attachments` | Upload image or file attachment (`multipart/form-data`) |
| `GET` | `/api/attachments/{id}` | Authorized download/preview for conversation members |

---

## 10. WebSocket Event Documentation

Connect to `ws://<API_HOST>/ws?token=<SESSION_TOKEN>`.

### Client → Server Events
- `{"type": "typing", "conversation_id": 1, "typing": true}` — Broadcast typing state to conversation members.
- `{"type": "ping"}` — Heartbeat keepalive (server replies `{"type": "pong"}`).

### Server → Client Events
- `{"type": "message.new", "message": {...}}` — New message persisted in a conversation.
- `{"type": "message.update", "message": {...}}` — Message edited, deleted, or reaction updated.
- `{"type": "message.status", "message_id": 1, "conversation_id": 1, "status": "delivered"|"read"}` — Delivery or read receipt update.
- `{"type": "message.expired", "conversation_id": 1, "message_ids": [...]}` — Disappearing messages expired.
- `{"type": "conversation.upsert", "conversation": {...}, "removed": false}` — Conversation created, updated, or member removed.
- `{"type": "typing", "conversation_id": 1, "user_id": 2, "typing": true}` — Member typing state.
- `{"type": "presence", "user_id": 2, "online": true, "last_seen": "..."}` — Contact online/offline status change.

---

## 11. Demo Credentials

Every seeded account uses:
- **Mock OTP:** `123456`
- **Password (optional):** `password123`

### Indian Contacts
| Name | Username | Phone |
| --- | --- | --- |
| Satyam Sharma | `satyam` | `+917015683316` |
| Raghav Verma | `raghav` | `+919811223344` |
| Ananya Iyer | `ananya` | `+919820445566` |
| Priya Nair | `priya` | `+919900112233` |
| Arjun Mehta | `arjun` | `+919876543210` |

### International Contacts
| Name | Username | Phone |
| --- | --- | --- |
| Alice Chen | `alice` | `+15550000001` |
| Bob Martinez | `bob` | `+15550000002` |
| Charlie Nguyen | `charlie` | `+447700900123` |
| David Patel | `david` | `+15550000004` |
| Elena Rostova | `elena` | `+4915123456789` |
| Kenji Sato | `kenji` | `+819012345678` |
| Eve Okonkwo | `eve` | `+15550000005` |

Seeded groups: **Project Nightingale**, **Design & Security Review**, and **Global Engineering Sync**, plus **Note to Self** chats.  
To test real-time two-user messaging locally, sign in as **Satyam** (or **Alice**) in one browser window and **Raghav** (or **Bob**) in an incognito/private window.

---

## 12. How to Run Tests

### Backend Tests (API, Auth, WebSockets, Groups, Attachments, Receipts, Pagination)

```bash
cd backend
python -m unittest discover -s tests -v
```

### Frontend Verification (Production Build, TypeScript, ESLint)

```bash
cd frontend
npm run build
npx tsc --noEmit
npm run lint
```

---

## 13. Deployment Instructions

### Frontend (Vercel)
1. Import the repository in Vercel and set **Root Directory** to `frontend`.
2. Add environment variable `NEXT_PUBLIC_API_URL=https://<your-backend-domain>`.
3. Deploy (`frontend/vercel.json` is preconfigured for Next.js).

### Backend (Render Free Plan)
1. Deploy `backend/` on Render Free using [render.yaml](render.yaml) (no paid disk required for the demo):
   - Build command: `pip install -r requirements.txt`
   - Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
   - Environment variables:
     - `DATABASE_URL=sqlite:////tmp/signal_clone.db`
     - `UPLOAD_DIR=/tmp/uploads`
     - `CORS_ORIGINS=https://<your-vercel-app>.vercel.app`
     - `SECRET_KEY=<generated-random-string>`
     - `MOCK_OTP=123456`
2. **SQLite Ephemeral Storage Limitation on Render Free Tier:** Render's free plan uses an ephemeral filesystem (`/tmp`). On every redeploy or after ~15 minutes of inactivity (when the free instance spins down), SQLite in `/tmp/signal_clone.db` and files in `/tmp/uploads` reset, and the backend automatically re-initializes the schema and re-seeds the demo accounts on startup. For permanent production persistence, attach a Render persistent disk (`/var/data`) or migrate to a hosted database later.

---

## 14. Limitations & Mocked Features

- **End-to-End Encryption**: Simulated in UI banners and Safety Numbers; messages are stored in SQLite so the server can persist history and receipts.
- **OTP Verification**: Mocked with configurable `MOCK_OTP` (`123456`); no SMS gateway is connected.
- **Voice Calls, Video Calls, Stories, Linked Devices**: Implemented as Coming Soon placeholders per assignment specification.
- **Single-Instance WebSockets**: In-memory `ConnectionManager` targets a single FastAPI worker process (suitable for SQLite single-node deployments).
