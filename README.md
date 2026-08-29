<div align="center">

  <h1>ReachInbox Email Job Scheduler</h1>

  <p>
    <strong>A high-throughput, horizontally scalable email outreach and background scheduling platform.</strong>
  </p>

  <p>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" /></a>
    <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
    <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" /></a>
    <a href="https://redis.io/"><img src="https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis" /></a>
    <a href="https://www.elastic.co/"><img src="https://img.shields.io/badge/Elasticsearch-005571?style=for-the-badge&logo=elasticsearch&logoColor=white" alt="Elasticsearch" /></a>
  </p>
</div>

<details open>
  <summary><b>Table of Contents</b></summary>
  <ol>
    <li><a href="#overview">Overview</a></li>
    <li><a href="#system-architecture">System Architecture</a></li>
    <li><a href="#core-capabilities">Core Capabilities</a></li>
    <li><a href="#repository-structure">Repository Structure</a></li>
    <li><a href="#local-development-guide">Local Development Guide</a></li>
    <li><a href="#environment-configuration">Environment Configuration</a></li>
    <li><a href="#production-deployment">Production Deployment</a></li>
  </ol>
</details>

<br/>

## Overview

The **Email Job Scheduler** is an enterprise-grade, multi-tenant SaaS backend and frontend designed for high-volume email outreach. 

Email marketing and cold outreach campaigns require precise timing, delivery tracking, and strict adherence to provider rate limits (such as Google Workspace or Office 365 limits) to maintain high domain reputation. This platform solves the complex distributed systems challenge of scheduling thousands of delayed tasks, adhering to strict concurrency and throughput boundaries, and providing a seamless user interface for campaign management.

## System Architecture

The platform utilizes an event-driven architecture centered around Redis and BullMQ to guarantee at-least-once delivery semantics for email dispatch.

```mermaid
graph TD
    subgraph Frontend Tier
        UI[Next.js Client Application]
    end

    subgraph API Tier
        API[Express API Server]
        Auth[OAuth & Session Middleware]
    end

    subgraph Data Tier
        DB[(PostgreSQL / Neon)]
        Redis[(Redis Cache & Queues)]
        Search[(Elasticsearch Node)]
    end

    subgraph Worker Tier
        Worker[BullMQ Worker Instance]
        RateLimit[Rate Limiting Engine]
    end

    subgraph External Systems
        SMTP[Email Provider / SMTP]
        Slack[Slack Webhook]
    end

    UI -->|JWT Auth Requests| API
    API -->|Validate Token| Auth
    API -->|Write Campaign Meta| DB
    API -->|Enqueue Outreach Jobs| Redis

    Worker -->|Consume Queue| Redis
    Worker -->|Evaluate Hourly Quota| RateLimit
    RateLimit -->|If Exceeded| Slack
    Worker -->|If Permitted, Send| SMTP

    Worker -->|Sync Status| DB
    Worker -->|Index Analytics| Search
```

## Core Capabilities

- **Distributed Background Processing**: Leverages BullMQ for reliable job execution, retries, exponential backoffs, and stalled job recovery.
- **Adaptive Rate Limiting**: Employs a Redis-backed token-bucket approach to ensure users never exceed their hourly SMTP limits. Excess jobs are gracefully paused and rescheduled.
- **Elasticsearch Analytics**: Offloads heavy text-search and status aggregation queries to Elasticsearch, keeping the primary PostgreSQL database highly performant.
- **Multi-Tenant Security**: Stateless JWT-based authentication via NextAuth, with tenant IDs inherently bound to all database queries to prevent data leakage.
- **Slack Operations Hook**: Native integration for operational observability. Failed campaigns or rate-limit violations trigger real-time alerts to the administrative team.

## Repository Structure

```text
email-job-scheduler/
├── backend/                  # Node.js / Express API & Workers
│   ├── prisma/               # Database schemas and migrations
│   ├── src/
│   │   ├── api/              # Express routes and controllers
│   │   ├── config/           # Environment validation (Zod)
│   │   ├── infrastructure/   # Database, Redis, and Elastic singletons
│   │   ├── jobs/             # BullMQ queue definitions and workers
│   │   └── services/         # Core business logic (Rate Limiter, Nodemailer)
│   ├── Dockerfile            # Multi-stage production image
│   └── package.json
└── frontend/                 # Next.js 14 Client Application
    ├── app/                  # App Router pages and layouts
    ├── components/           # Reusable React components
    ├── lib/                  # Axios interceptors and utilities
    └── package.json
```

## Local Development Guide

### 1. Prerequisites
Ensure you have the following installed on your local machine:
- [Node.js](https://nodejs.org/) (v18+)
- [PostgreSQL](https://www.postgresql.org/) (Running on port 5432)
- [Redis](https://redis.io/) (Running on port 6379 or 6380)
- [Elasticsearch](https://www.elastic.co/) (Running on port 9200)

### 2. Backend Setup
Navigate to the backend directory and install dependencies:
```bash
cd backend
npm install
```

Copy the environment template and apply database migrations:
```bash
cp .env.example .env
npx prisma db push
npx prisma generate
```

Start the API server and BullMQ worker:
```bash
npm run dev
```
*The API will be available at `http://localhost:3001` and the BullMQ Dashboard at `http://localhost:3001/admin/queues`.*

### 3. Frontend Setup
Navigate to the frontend directory and install dependencies:
```bash
cd frontend
npm install # or bun install
```

Copy the environment template and start the development server:
```bash
cp .env.example .env
npm run dev
```
*The application will be available at `http://localhost:3000`.*

## Environment Configuration

### Backend (`backend/.env`)
The backend requires the following configuration to operate securely:

| Variable | Description | Default / Example |
|----------|-------------|-------------------|
| `PORT` | The port the Express API binds to. | `3001` |
| `DATABASE_URL` | PostgreSQL connection string. | `postgresql://user:pass@localhost:5432/db` |
| `REDIS_HOST` | Hostname for the Redis server. | `localhost` |
| `REDIS_PORT` | Port for the Redis server. | `6380` |
| `ELASTICSEARCH_NODE` | Elasticsearch endpoint URL. | `http://localhost:9200` |
| `WORKER_CONCURRENCY` | Number of concurrent jobs the worker processes. | `5` |
| `SLACK_CLIENT_ID` | Slack App ID for rate-limit notifications. | `***` |
| `SLACK_CLIENT_SECRET` | Slack App Secret. | `***` |

### Frontend (`frontend/.env`)
| Variable | Description | Default / Example |
|----------|-------------|-------------------|
| `NEXT_PUBLIC_API_URL` | The public endpoint of the backend API. | `http://localhost:3001` |
| `NEXTAUTH_URL` | Base URL for NextAuth.js callbacks. | `http://localhost:3000` |
| `NEXTAUTH_SECRET` | Secret key for JWT encryption. | `generate-a-secure-string` |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID. | `***` |
| `GOOGLE_CLIENT_SECRET`| Google OAuth Client Secret. | `***` |

## Production Deployment

The architecture is designed to be horizontally scalable and deployable to modern cloud providers.

**Recommended Topology:**
1. **Frontend**: Deploy the `frontend/` directory to **Vercel** for automatic Edge CDN distribution.
2. **Backend**: Deploy the `backend/` directory as a Docker container to **Render** (Web Service), AWS App Runner, or AWS Fargate. 
3. **State Management**: Utilize managed services for persistence (e.g., NeonDB for Postgres, Upstash for Redis, Elastic Cloud for Search).

*Note: The backend must be deployed to an environment that supports long-running processes (like Render Web Services or ECS) to ensure the background BullMQ workers are not prematurely terminated.*

## Ethereal Email Setup

To test email sending locally without spamming real addresses, the platform is configured to use [Ethereal Email](https://ethereal.email/):
1. Go to Ethereal Email and click **"Create Ethereal Account"**.
2. Copy the generated **Username** and **Password**.
3. In your `backend/.env` file, set the variables:
   ```env
   ETHEREAL_USER=your_ethereal_username
   ETHEREAL_PASS=your_ethereal_password
   ```
4. Emails sent from the app will now be intercepted by Ethereal. You can view them by logging into Ethereal's web interface.

## Detailed Architecture Overview

- **How Scheduling Works**: 
  When a user schedules an email, the backend calculates the delay in milliseconds from the current time to the requested `startTime`. The job is added to a BullMQ queue with this calculated delay. Redis safely stores this job until the precise timestamp is reached, at which point it is moved to the active queue for a worker to pick up.
- **How Persistence on Restart is Handled**: 
  Because BullMQ stores all job states (waiting, active, delayed, failed) directly in the Redis database, they survive application restarts. If the Node.js process crashes or is restarted, it will automatically reconnect to Redis, resume processing the delayed queue, and retry any active jobs that were abruptly interrupted (stalled jobs).
- **How Rate Limiting & Concurrency are Implemented**: 
  Concurrency is managed at the worker level via the `WORKER_CONCURRENCY` environment variable (default: 5), determining how many emails are sent simultaneously. Rate limiting is enforced using a token-bucket algorithm or BullMQ's native rate-limiter, ensuring that the number of dispatched jobs strictly adheres to the limits (e.g., max emails per hour/second). If the limit is hit, jobs are delayed and re-queued automatically until capacity frees up.

## Features Implemented

### Backend
- **Scheduler**: BullMQ integration for delayed execution of email dispatch.
- **Persistence**: Safe restart capability thanks to Redis-backed queue state.
- **Rate Limiting**: Throttles email dispatch to avoid breaking SMTP quotas.
- **Concurrency**: Parallel processing capabilities with a configurable concurrent worker limit.

### Frontend
- **Login**: Integrated with Google OAuth for secure, simple sign-on.
- **Dashboard**: High-level metrics and campaign overviews.
- **Compose**: Interface for users to write emails and set custom scheduled delivery times.
- **Tables**: List views separating 'Scheduled' and 'Sent' emails for easy tracking.

## Demo Video

[Watch the Short Demo Video](https://drive.google.com/file/d/1qNrvc9AI3TF2mes8F-hwFMZ136pV8fQC/view?usp=sharing)
*(Includes scheduled email creation, dashboard overview, server restart persistence demonstration, and rate limiting in action.)*

## Assumptions, Shortcuts & Trade-offs

- **SMTP Provider**: Assumed the use of Ethereal Email for testing. In a real-world application, integrating with SendGrid, AWS SES, or Mailgun via API would offer better reliability and event webhooks than pure SMTP.
- **In-Memory Caching vs. Real-Time WebSockets**: To save time, real-time status updates on the frontend might rely on polling or refreshing rather than full WebSocket/Server-Sent Events implementation.
- **Simplified Rate Limiting**: The rate limit is globally applied per worker or queue. For a true multi-tenant system, rate limits would need to be strictly partitioned per user/tenant (using dynamic BullMQ rate limit keys per tenant).
