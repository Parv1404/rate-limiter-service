# PULSE - Rate Limiter Service
![Screenshot](assets/images/dashboard.png)

A token-bucket rate-limiting service built with Express, TypeScript, MongoDB, and a React/Vite monitoring dashboard.

To understand what rate limiting is, see [ByteByteGo](https://bytebytego.com/courses/system-design-interview/design-a-rate-limiter).

**Live demo:** [https://pulse-rate-limiter.onrender.com](https://pulse-rate-limiter.onrender.com) (sign up with your email to get an API key and access the dashboard)

## Table of Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Run and modify the application locally](#run-and-modify-the-application-locally)
- [API](#api)
  - [Endpoints](#endpoints)
  - [Authentication](#authentication)
  - [Register and verify an account](#register-and-verify-an-account)
  - [Manage tiers](#manage-tiers)
  - [Manage an API key](#manage-an-api-key)
  - [Check a request limit](#check-a-request-limit)
  - [Metrics](#metrics)
- [Testing concurrent requests](#testing-concurrent-requests)
- [Future Iterations](#future-iterations)
- [License](#license)
- [Author](#author)

## Features

- Atomic token-bucket updates using MongoDB
- Per-client buckets with unique client keys
- Configurable limits by user tier
- Concurrent-request safety with duplicate-key retry handling
- Email OTP signup and JWT-based authentication
- IP-level rate limiting on the service's own endpoints
- Health-check, limiter, admin configuration, and metrics endpoints
- React dashboard with live aggregate and per-client metrics
- Can run as a standalone service or be integrated into other apps via authenticated endpoints 

## Tech stack
| Layer | Technology |
|---|---|
| Backend | Node.js, Express, TypeScript |
| Database | MongoDB |
| Auth | JWT, email OTP (Nodemailer), API keys |
| Frontend | React (JSX), Vite |

## How it works
Every client (identified by `client_key`) gets its own **token bucket**:
 
- **Capacity** is the tier's `burst_size`: the most requests a client can make in a quick burst.
- **Refill** happens at the tier's `refill_rate`, in tokens per second.
- **Each request costs 1 token.** If a token is available the request is allowed (`200 ALLOW`), otherwise it is rejected (`429 DENY`) with a `Retry-After` header.
- **Updates are atomic.** Refilling and consuming a token happen in a single MongoDB operation, so concurrent requests for the same client can't double-spend a token.
- **First request for a client:** the bucket is created on demand. If two requests race to create it, the duplicate-key error is caught and the request is retried against the existing bucket.


## Project structure
 
```
Rate-limiter-service/
├── assets/
│   └── images/
│       └── dashboard.png
├── frontend/
|   ├── public/
|   |     ├──  apple-touch-icon.png
|   |     |  favicon-16x16.png
|   |     |  favicon-32x32.png
|   |     |  site.webmanifest
│   ├── src/
│   │   ├── pages/
│   │   │   ├── dashboard/
│   │   │   │   ├── apikey.jsx       # API key management
│   │   │   │   ├── helpers.jsx
│   │   │   │   ├── monitor.jsx      # Live metrics view
│   │   │   │   ├── runTest.jsx      # In-browser limiter test
│   │   │   │   ├── shell.jsx        # Dashboard layout
│   │   │   │   └── tiers.jsx        # Tier configuration
│   │   │   ├── auth.jsx
│   │   │   ├── home.jsx
│   │   │   ├── signin.jsx
│   │   │   ├── signup.jsx
│   │   │   └── verify-otp.jsx
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   ├── styles.css
│   │   └── theme.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── public/
│   ├── assets/                      # Generated frontend bundles
│   └── index.html                   # Generated frontend entry
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.ts                # MongoDB connection
│   │   │   └── mailer.ts            # Email (OTP) setup
│   │   ├── controllers/
│   │   │   ├── admin.controller.ts  # Tiers and API key management
│   │   │   ├── limiter.controller.ts # Token bucket logic
│   │   │   ├── signIn.controller.ts
│   │   │   ├── signUp.controller.ts
│   │   │   └── verifyOTP.controller.ts
│   │   ├── middlewares/
│   │   │   ├── apiKeyMiddleware.ts  # x-api-key auth
│   │   │   ├── authMiddleware.ts    # JWT auth
│   │   │   └── ipRateLimiter.ts     # IP-level limiting
│   │   ├── routes/
│   │   │   └── api.routes.ts
│   │   ├── utils/
│   │   │   └── otp.ts
│   │   ├── validation/
│   │   │   └── schemas.ts           # Request validation
│   │   └── metrics.ts               # In-memory metrics
│   ├── .env.example                 # Copy to .env
│   ├── .gitignore
│   ├── app.ts
│   ├── index.ts
│   ├── package.json
│   ├── test.mjs                     # Concurrency test
│   └── tsconfig.json
└── README.md
```

## Run and modify the application locally

### Prerequisites
 
- Node.js with npm
- MongoDB (local instance or MongoDB Atlas)
- In production, this application currently uses the Brevo email service. Inorder to use the email service for local development, simply uncomment the blocks in `server/src/config/mailer.ts`, `server/src/controllers/signUp.controller.ts` and `server/src/controllers/verifyOTP.controller.ts` and comment the blocks that use Brevo client or setup the Brevo configuration. You can also use your own email service by modifying the mailer configuration.
 
### 1. Clone the repo
 
```bash
git clone https://github.com/Parv1404/Rate-limiter-service.git
cd Rate-limiter-service
```
 
### 2. Set up the backend
 
```bash
cd server
npm install
```
 
Create `server/.env` (you can copy `.env.example`):
 
```env
PORT=3000  # if you change this, update the frontend API calls too
DB_URI=mongodb://127.0.0.1:27017  # use your Atlas URI if remote
EMAIL_USER=your_email@example.com
EMAIL_PASS=your_app_password  # Gmail users: use an app password, not your normal password
JWT_SECRET=your_long_random_string
```
 
`EMAIL_USER` and `EMAIL_PASS` are used to send signup verification codes. To generate a strong `JWT_SECRET`:
 
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
 
### 3. Set up the frontend
 
```bash
cd frontend
npm install
```
 
### 4. Start both servers
 
```bash
# terminal 1, in server/
npm run dev
 
# terminal 2, in frontend/
npm run dev
```
 
The API runs at `http://localhost:3000` by default (set by `PORT` in `.env`). The dashboard URL is printed by Vite in the second terminal.

### Deploying the frontend and API separately

Set the frontend build environment variable `VITE_API_URL` to the public origin of the deployed API, without a trailing slash or `/api` path (for example, `https://api.example.com`). The frontend sends authentication requests to that origin. If the variable is unset, local development continues to use Vite's `/api` proxy.

Set the backend environment variable `ALLOWED_ORIGIN` to the exact public origin serving the frontend (for example, `https://app.example.com`) so the API accepts cross-origin requests from it. Configure these values in the respective deployment services; `VITE_API_URL` is embedded when the frontend is built.

## API

All endpoints are prefixed with `/api`. Send `Content-Type: application/json` for requests with a JSON body.

### Endpoints

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| `GET` | `/api/health` | None | Check that the service is running |
| `POST` | `/api/signup` | None | Start registration and send an email verification code |
| `POST` | `/api/verify-otp` | None | Verify an email and create the account |
| `POST` | `/api/resend-otp` | None | Send another verification code |
| `POST` | `/api/signin` | None | Sign in and receive a JWT |
| `GET` | `/api/admin/tiers` | Bearer JWT | List tiers for the authenticated organization |
| `POST` | `/api/admin/tiers` | Bearer JWT | Create or update an organization tier |
| `DELETE` | `/api/admin/tiers/:user_tier` | Bearer JWT | Delete an organization tier |
| `POST` | `/api/admin/api-key` | Bearer JWT | Generate a replacement API key |
| `POST` | `/api/limiter` | `x-api-key` header | Check a client's request against its tier limit |
| `GET` | `/api/metrics` | Bearer JWT | Get in-memory traffic metrics for the organization |

`GET /api/health` returns `Service is up and running` with status `200`.

### Authentication

Use the JWT returned by sign-in or email verification in protected requests:

```http
Authorization: Bearer <token>
```

JWTs expire after one day. The limiter endpoint uses an API key instead, sent in the `x-api-key` header.

### Register and verify an account

#### `POST /api/signup`

```json
{
  "orgName": "Acme",
  "email": "developer@example.com",
  "password": "your-password"
}
```

On success, returns `200` and sends a verification code to the supplied email. The code expires after five minutes. Invalid or missing fields return `400`; duplicate organizations or emails return `409`.

#### `POST /api/verify-otp`

```json
{
  "email": "developer@example.com",
  "otp": "123456"
}
```

On success, returns `200` with the organization, a JWT, and the initial API key:

```json
{
  "message": "Email verified successfully",
  "org_name": "Acme",
  "email": "developer@example.com",
  "token": "<jwt>",
  "api_key": "<api-key>"
}
```

**The API key is returned in plaintext only at creation; save it securely.** Invalid or expired codes return `400`; no pending registration returns `404`; too many attempts return `429`.

#### `POST /api/resend-otp`

```json
{
  "email": "developer@example.com"
}
```

Returns `200` when a new code is sent. Resend requests are subject to a 30-second cooldown (`429`). Missing email returns `400`; no pending registration returns `404`.

#### `POST /api/signin`

```json
{
  "email": "developer@example.com",
  "password": "your-password"
}
```

Returns `200` with a JWT and organization name:

```json
{
  "message": "Signed in successfully",
  "token": "<jwt>",
  "org_name": "Acme"
}
```

Unverified accounts return `403`; invalid credentials return `401`.

### Manage tiers

These endpoints require a Bearer JWT. The organization is taken from the token.

#### `GET /api/admin/tiers`

Returns `200` with an array of configured tiers. Authentication failures return `401`.

```json
[
  {
    "user_tier": "free",
    "refill_rate": 2,
    "burst_size": 20
  }
]
```

#### `POST /api/admin/tiers`

Create or update a tier:

```json
{
  "user_tier": "free",
  "refill_rate": 2,
  "burst_size": 20
}
```

`user_tier` must be a non-empty string of at most 50 characters, `refill_rate` must be greater than zero, and `burst_size` must be a positive whole number. Returns `200` when saved; invalid values return `400`.

#### `DELETE /api/admin/tiers/:user_tier`

Delete the named tier. URL-encode the tier name if needed. Returns `200` when deleted or `404` if it does not exist.

### Manage an API key

#### `POST /api/admin/api-key`

Requires a Bearer JWT and no request body. Returns `200` with the new `api_key`. Generating a new key invalidates the previous key; store the returned value securely. The key is returned only once.

### Check a request limit

#### `POST /api/limiter`

Send the organization's API key in `x-api-key` and provide:
 
```json
{
  "client_key": "user_999",
  "client_tier": "free"
}
```
 
`client_key` must be a non-empty string of at most 128 characters. `client_tier` must name a configured tier.
 
- `200` with body `ALLOW` when a token is available.
- `429` with body `DENY` when the bucket has no available token.
- `400` for invalid input, `401` for an invalid API key, `404` when the tier is not configured, or `500` for a server/configuration error.
 
The response includes `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers. Denied responses also include `Retry-After`.
 
Each client has a bucket in the MongoDB `rate-limiter-service.client_buckets` collection.
 
**Example request**
 
```bash
curl -i -X POST http://localhost:3000/api/limiter \
  -H "x-api-key: <your-api-key>" \
  -H "Content-Type: application/json" \
  -d '{"client_key":"user_999","client_tier":"free"}'
```
 
**Allowed response**
 
```http
HTTP/1.1 200 OK
X-RateLimit-Limit: 20
X-RateLimit-Remaining: 19
 
ALLOW
```
 
**Denied response**
 
```http
HTTP/1.1 429 Too Many Requests
X-RateLimit-Limit: 20
X-RateLimit-Remaining: 0
Retry-After: 1
 
DENY
```



### Metrics

#### `GET /api/metrics`

Requires a Bearer JWT. Returns metrics for the organization in the token:

```json
{
  "generatedAt": 1710000000000,
  "totals": {
    "requests": 25,
    "allowed": 20,
    "denied": 5
  },
  "clients": [
    {
      "clientKey": "user_999",
      "totalRequests": 25,
      "allowed": 20,
      "denied": 5,
      "requestsPerSecond": 2.5,
      "deniesPerSecond": 0.5,
      "denyRate": 0.2
    }
  ]
}
```

Metrics are stored in memory, retain event data for five minutes, and reset when the server restarts. The dashboard refreshes this endpoint every second.

## Testing concurrent requests

The server includes a script that sends many concurrent requests for the same client to test atomicity and duplicate-key handling. Run it from the `server` directory:

```bash
cd server
node test.mjs
```

Before running it:

1. Start the API and sign up an organization.
2. Configure the tier the script uses.
3. Paste your API key into the script.

## Future Iterations

- Move bucket state to Redis (atomic Lua scripts) to cut latency and MongoDB load at high traffic.
- Add alternative algorithms (leaky bucket, sliding window) selectable per tier.
- Persist metrics so they survive restarts.

 
## License
 
This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
 
## Author
 
**Parv Aggarwal**
B.Tech CSE, HBTU Kanpur
 
[LinkedIn](https://www.linkedin.com/in/parv-aggarwal-85519431a) | [GitHub](https://github.com/Parv1404)


