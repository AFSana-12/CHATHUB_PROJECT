# ChatHub — Remote Team Workspace (Backend)

A real-time team collaboration backend, similar to a mini Slack. Users sign up, create workspaces, organize conversations into channels, and chat live. Access is controlled by roles inside each workspace.

> Built to practice how backend concepts (auth, RBAC, WebSockets, pagination, caching) work **together** in one system, not in isolation.

---

## Architecture Overview

```text
Client (REST API + Socket.io)
        │
        ▼
┌───────────────────────────────────────────────────────────┐
│                Docker Compose (3 Services)                │
│                                                           │
│  [backend] ──────► MongoDB Atlas (Users, Workspaces,      │
│     │                              Channels, Messages)    │
│     │                                                     │
│     ├────────────► [redis]                                │
│     │                ├── ratelimit:*     (Rate limiting)  │
│     │                ├── presence:user:* (Online status)  │
│     │                ├── OTP keys + TTL  (Password reset) │
│     │                └── bull:email:*    (Job queue)      │
│     │                                                     │
│     └────────────► [worker] ──► Nodemailer ──► Ethereal   │
│                     (Welcome & OTP email processing)      │
└───────────────────────────────────────────────────────────┘
```

---

## Features

### Authentication
- Register / login / logout with JWT stored in an **httpOnly cookie** (protects the token from XSS)
- Cookie uses `sameSite` and `secure` (in production) to reduce CSRF risk
- Passwords hashed with **bcrypt** via a Mongoose `pre('save')` hook
- **Google OAuth 2.0** (Passport.js) with account linking: if the email already exists, the Google account is linked instead of creating a duplicate user
- Generic "Invalid credentials" error so attackers cannot find which emails are registered
- **Forgot Password / Reset Password with OTP** using Node's built-in `crypto` module, hashed OTP storage in Redis with TTL, and background email delivery

### Workspaces and Role-Based Access Control
- A user can create a workspace and becomes its **owner**
- Roles per workspace: `owner`, `admin`, `member` (a user can have different roles in different workspaces)
- Reusable `checkWorkspaceRole([...])` middleware protects routes by role
- Owner/admin can add members and create channels; members can read and chat

### Channels and Messages
- Channels belong to a workspace
- Messages belong to a channel and store the sender
- Compound index on `{ channel, createdAt }` for fast message history queries
- **Cursor-based pagination** for message history (stable while new messages keep arriving, unlike offset pagination)

### Real-Time Chat (Socket.io)
- Socket connections are authenticated by verifying the JWT cookie during the handshake
- Each channel is a Socket.io room; messages are broadcast only to users in that room
- Events: `joinChannel`, `leaveChannel`, `sendMessage`, `newMessage`
- Messages are saved to MongoDB **before** being broadcast

### Rate Limiting (Redis + Lua)
- Reusable `rateLimit({ keyPrefix, limit, windowSeconds })` middleware protecting `/login`, `/forgot-password`, and `/reset-password`
- Atomic Redis Lua script (`INCR` + `EXPIRE`) prevents race conditions and returns `429 Too Many Requests` with a `Retry-After` header
- **Fail-open design:** if Redis is unreachable, rate limiting logs the error and allows requests through instead of locking out all users

### Background Email Queue (BullMQ + Separate Worker)
- Registration and forgot-password enqueue email jobs into Redis via BullMQ instead of blocking HTTP responses on SMTP delivery
- A separate worker process (`src/Workers/email.worker.js`) processes welcome-email and OTP email jobs with concurrency and retry with exponential backoff
- Uses Nodemailer + Ethereal for development/testing email delivery

### Containerization (Docker and Docker Compose)
- Multi-container local setup running `backend`, `worker`, and `redis` together via `compose.yml`
- Redis container includes a **healthcheck** so backend and worker wait until Redis is ready
- `.env` secrets are excluded via `.dockerignore` and injected at runtime

---

## Tech Stack

| Area | Tools |
|---|---|
| Runtime / Framework | Node.js, Express (ES Modules) |
| Database | MongoDB, Mongoose |
| Auth | JWT, bcryptjs, Passport (Google OAuth 2.0), cookie-parser |
| Real-time | Socket.io |
| Cache / Presence | Redis (ioredis) |
| Background Jobs & Email | BullMQ, Nodemailer (Ethereal for dev/testing) |
| Containers | Docker, Docker Compose |
| Testing | Jest, Supertest, socket.io-client |

---

## Project Structure

```text
chathub-backend/
├── Config/                 # Database, Passport, and Redis connections
├── src/
│   ├── Controller/         # auth, message
│   ├── Middlewares/        # channelAccess, rateLimit
│   ├── models/             # User, Workspace, Channel, Message
│   ├── queues/             # email.queue.js (BullMQ Producer)
│   ├── Routes/             # auth, channel, message
│   ├── Services/           # mail.service, otp.service
│   ├── Sockets/            # socketAuth, chatHandler, socketManager, presence.service
│   └── Workers/            # email.worker.js (BullMQ Consumer)
├── tests/
│   ├── auth.test.js        # Authentication & OTP tests
│   └── workSpace.test.js   # Workspace & Channel tests
├── .dockerignore           # Files to exclude from Docker image
├── app.js                  # Express app setup
├── compose.yml             # Multi-container setup (API, Redis, Worker)
├── Dockerfile              # Backend image recipe
├── package.json
├── package-lock.json
└── server.js               # HTTP + Socket.io entry point
```

---

## Getting Started

### Prerequisites
- Node.js 22+ (or Docker and Docker Compose)
- MongoDB (Atlas or local)
- Google OAuth credentials (Google Cloud Console)
- Ethereal SMTP account (for testing emails locally)

### 1. Environment Variables

Create a `.env` file in the root directory:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000

# MongoDB
MONGO_URI=your_mongodb_uri
MONGO_TEST_URI=your_separate_test_mongodb_uri

# Auth
JWT_SECRET=your_jwt_secret
JWT_EXPIRE=7d

# Google OAuth
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/v1/auth/google/callback

# Email (Ethereal for local testing)
SMTP_HOST=smtp.ethereal.email
SMTP_PORT=587
SMTP_USER=your_ethereal_username
SMTP_PASS=your_ethereal_password
```

### 2. Run with Docker Compose (Recommended)

Starts `backend`, `worker`, and `redis` together (`compose.yml` automatically passes `REDIS_URL=redis://redis:6379` inside the Docker network):

```bash
docker compose up --build -d
docker compose ps
```

View logs:

```bash
docker compose logs -f backend
docker compose logs -f worker
```

Stop containers:

```bash
docker compose down
```

### 3. Run Locally (Without Docker for Node)

Make sure Redis is reachable on `127.0.0.1:6379`, then run the API and worker in two terminals:

```bash
# Terminal 1 — API + Socket.io server
npm run dev
```

```bash
# Terminal 2 — Background email worker
node src/Workers/email.worker.js
```

---

## Testing

Integration tests are written with **Jest**, **Supertest**, and **socket.io-client**, and run sequentially (`--runInBand`) against a separate MongoDB test database.

### Test environment
Make sure `MONGO_TEST_URI` is set in `.env` and points to a **different** database than `MONGO_URI`. Tests will abort if `MONGO_TEST_URI` matches `MONGO_URI`.

### Run tests

```bash
npm test
```

### Test coverage
- User registration, login, logout, and protected profile access
- Password hashing (including keeping the password valid after profile updates)
- Role-based access control for workspace owners, admins, and members
- Workspace membership checks on protected routes
- Channel creation and message pagination
- Authenticated Socket.io connections, room authorization, and real-time messaging

---

## API Overview

### Auth

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/register` | Register a user and queue welcome email |
| POST | `/api/v1/auth/login` | Login, sets httpOnly cookie (rate-limited) |
| GET | `/api/v1/auth/logout` | Clear cookie |
| GET | `/api/v1/auth/profile` | Current user (protected) |
| GET | `/api/v1/auth/google` | Start Google OAuth |
| POST | `/api/v1/auth/forgot-password` | Generate OTP and queue reset email (rate-limited) |
| POST | `/api/v1/auth/reset-password` | Verify OTP and reset password (rate-limited) |

### Workspaces

| Method | Endpoint | Role |
|---|---|---|
| POST | `/api/v1/workspaces` | Any logged-in user |
| GET | `/api/v1/workspaces` | Any logged-in user |
| POST | `/api/v1/workspaces/:workspaceId/members` | owner, admin |

### Channels and Messages

| Method | Endpoint | Role |
|---|---|---|
| POST | `/api/v1/workspaces/:workspaceId/channels` | owner, admin |
| GET | `/api/v1/workspaces/:workspaceId/channels` | member and above |
| POST | `/api/v1/channels/:channelId/messages` | workspace member |
| GET | `/api/v1/channels/:channelId/messages?limit=20&cursor=<id>` | workspace member |

### Socket.io Events

| Direction | Event | Payload |
|---|---|---|
| Client to server | `joinChannel` | `channelId` |
| Client to server | `leaveChannel` | `channelId` |
| Client to server | `sendMessage` | `{ channelId, content }` |
| Client to server | `presence:get` | `{ workspaceId }` |
| Server to client | `newMessage` | populated message object |

---

## Design Decisions

- **httpOnly cookie instead of localStorage:** JavaScript cannot read the token, so an XSS bug cannot steal it. `sameSite` helps limit CSRF.
- **Cursor pagination instead of offset:** In a live chat, new messages shift offset pages and cause duplicates or skips. A cursor anchors to a specific message.
- **Embedded members in Workspace:** Member lists are small and always read together with the workspace, so embedding avoids extra queries.
- **Password hashing in a model hook:** Hashing lives in one place (`User.model.js`) instead of being repeated across controllers.
- **Atomic Redis Lua script + fail-open rate limiting:** Combining `INCR` and `EXPIRE` inside one Lua script avoids keys getting stuck without a TTL. Failing open keeps login usable during a Redis outage.
- **Per-socket expiry in Redis Sorted Sets (instead of one user TTL):** Each connected device refreshes its own expiry score using Redis `TIME`, so one crashed device expires cleanly while another active device stays online. Redis errors surface as `unknown` rather than false `offline`.
- **Separate BullMQ worker container:** Email delivery happens asynchronously outside the HTTP request lifecycle, with retries and exponential backoff. Registration fails open on enqueue errors so an already-created user account is not broken.
- **Hashed OTPs in Redis:** Raw OTPs are sent to the user via email, while Redis stores only the hash with a short TTL.

---

## Roadmap

- [x] Docker and Docker Compose multi-container setup (backend, worker, redis)
- [x] Redis rate limiting with atomic Lua scripts
- [x] Redis per-socket online presence storage and lifecycle
- [x] Background email queue with BullMQ + separate worker (welcome and OTP emails)
- [x] Forgot password / reset password with crypto OTP
- [ ] AWS S3 file uploads (user avatars and channel attachments using presigned URLs)
- [ ] AWS cloud deployment (ECR, compute/container hosting, secrets management, reverse proxy / HTTPS cookies)
- [ ] Workspace presence snapshots and careful live presence broadcasts
- [ ] Redis message caching (cache-aside with invalidation) and Socket.io Redis adapter for horizontal scaling
- [ ] Security and observability hardening (helmet, input validation, structured Winston logging)
- [ ] Workspace email invites via BullMQ

---

## Author

**Afsana** — Backend developer (Node.js), learning cloud infrastructure (AWS) and AI integration.