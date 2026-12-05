# ChatHub — Remote Team Workspace (Backend)

A real-time team collaboration backend, similar to a mini Slack. Users sign up, create workspaces, organize conversations into channels, and chat live. Access is controlled by roles inside each workspace.

> Built to practice how backend concepts (auth, RBAC, WebSockets, pagination, caching) work **together** in one system, not in isolation.

---

## Features

### Authentication
- Register / login / logout with **JWT stored in an httpOnly cookie** (protects the token from XSS)
- Cookie uses `sameSite` and `secure` (in production) to reduce CSRF risk
- Passwords hashed with **bcrypt** via a Mongoose `pre('save')` hook
- **Google OAuth 2.0** (Passport.js) with account linking: if the email already exists, the Google account is linked instead of creating a duplicate user
- Generic "Invalid credentials" error so attackers cannot find which emails are registered

### Workspaces and Role-Based Access Control
- A user can create a workspace and becomes its `owner`
- Roles per workspace: `owner`, `admin`, `member` (a user can have different roles in different workspaces)
- Reusable `checkWorkspaceRole([...])` middleware protects routes by role
- Owner/admin can add members and create channels; members can read and chat

### Channels and Messages
- Channels belong to a workspace
- Messages belong to a channel and store the sender
- Compound index on `{ channel, createdAt }` for fast message history queries
- **Cursor-based pagination** for message history (stable while new messages keep arriving, unlike offset pagination)

### Real-Time Chat (Socket.io)
- Socket connections are **authenticated** by verifying the JWT cookie during the handshake
- Each channel is a Socket.io **room**; messages are broadcast only to users in that room
- Events: `joinChannel`, `leaveChannel`, `sendMessage`, `newMessage`
- Messages are saved to MongoDB before being broadcast

---

## Tech Stack

| Area | Tools |
|---|---|
| Runtime / Framework | Node.js, Express (ES Modules) |
| Database | MongoDB, Mongoose |
| Auth | JWT, bcryptjs, Passport (Google OAuth 2.0), cookie-parser |
| Real-time | Socket.io |
| Cache / Presence (in progress) | Redis (ioredis) |

---

## Project Structure

```
chathub-backend/
├── Config/            # db, passport (OAuth), redis
├── src/
│   ├── Controller/    # auth, workspace, channel, message
│   ├── Middlewares/   # protect (JWT), checkWorkspaceRole (RBAC)
│   ├── models/        # User, Workspace, Channel, Message
│   ├── Routes/
│   └── Sockets/       # socketAuth, chatHandler, socketManager
├── app.js             # Express app and middleware
└── server.js          # HTTP + Socket.io server entry
```

---

## Getting Started

## Testing

Integration tests are written with **Jest** and **Supertest** and run against a separate MongoDB test database.

### Test environment

Create a separate test database and add it to your `.env` file:

```env
MONGO_TEST_URI=mongodb://localhost:27017/chathub_test
```

Tests will fail if `MONGO_TEST_URI` is missing or matches `MONGO_URI`.

### Run tests

```bash
npm test
```

### Test coverage

- User registration, login, logout, and profile access
- Password hashing and secure authentication flow
- Role-based access control for workspace owners, admins, and members
- Workspace membership checks on protected routes
- Channel creation and message pagination

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)
- Google OAuth credentials (Google Cloud Console)

### Setup

```bash
git clone <your-repo-url>
cd chathub-backend
npm install
```

Create a `.env` file:

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/chathub
JWT_SECRET=your_jwt_secret
JWT_EXPIRE=7d
NODE_ENV=development
CLIENT_URL=http://localhost:3000

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/v1/auth/google/callback
```

Run:

```bash
npm run dev
```

---

## API Overview

### Auth
| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/register` | Register a user |
| POST | `/api/v1/auth/login` | Login, sets httpOnly cookie |
| GET | `/api/v1/auth/logout` | Clear cookie |
| GET | `/api/v1/auth/profile` | Current user (protected) |
| GET | `/api/v1/auth/google` | Start Google OAuth |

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
| POST | `/api/v1/channels/:channelId/messages` | logged-in user |
| GET | `/api/v1/channels/:channelId/messages?limit=20&cursor=<id>` | logged-in user |

### Socket.io Events
| Direction | Event | Payload |
|---|---|---|
| Client to server | `joinChannel` | `channelId` |
| Client to server | `leaveChannel` | `channelId` |
| Client to server | `sendMessage` | `{ channelId, content }` |
| Server to client | `newMessage` | populated message object |

---

## Design Decisions

- **httpOnly cookie instead of localStorage:** JavaScript cannot read the token, so an XSS bug cannot steal it. `sameSite` limits CSRF.
- **Cursor pagination instead of offset:** in a live chat, new messages shift offset pages and cause duplicates or skips. A cursor anchors to a specific message.
- **Embedded members in Workspace:** member lists are small and always read together with the workspace, so embedding avoids extra queries.
- **Password hashing in a model hook:** hashing lives in one place instead of being repeated in every controller.

---

## Roadmap

- [ ] Redis: online presence tracking, message caching, Socket.io adapter
- [ ] Rate limiting and OWASP hardening (helmet, input sanitization)
- [ ] Structured logging (Winston)
- [ ] File uploads in channels
- [ ] Email invites with a background job queue (BullMQ)

---

## Author

**Afsana** — Backend developer (Node.js), learning AI integration.