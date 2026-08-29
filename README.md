# Email Job Scheduler

A high-throughput, horizontally scalable email outreach and background scheduling platform.

## Demo Video
Watch the demo video here: [Demo Video](https://drive.google.com/file/d/1qNrvc9AI3TF2mes8F-hwFMZ136pV8fQC/view?usp=sharing)

## Features Implemented

### Backend
- **Scheduler**: Utilizes BullMQ and Redis to schedule and delay email jobs with precision.
- **Persistence**: Jobs are stored in Redis (backed by disk/AOF) and metadata is persisted in PostgreSQL to ensure no tasks are lost upon server restart.
- **Rate Limiting**: Custom token-bucket rate limiting mechanism evaluating hourly limits per sender, automatically delaying emails if limits are reached.
- **Concurrency**: Process multiple jobs simultaneously using BullMQ concurrency settings, while still respecting rate limits.

### Frontend
- **Login**: Integrated Google OAuth for seamless and secure authentication.
- **Dashboard**: Real-time overview of campaign statuses and metrics.
- **Compose**: Easy-to-use interface to create new email campaigns, set schedules, and define delays.
- **Tables**: Detailed views for "Scheduled" and "Sent" emails, showing real-time job status.

## Architecture Overview

### How Scheduling Works
When a user schedules an email campaign from the frontend, the backend calculates the exact dispatch time for each email based on the requested start time and `delayBetweenEmails`. It then enqueues these as delayed jobs into a BullMQ queue backed by Redis. BullMQ automatically promotes delayed jobs to active jobs when their timestamp arrives.

### How Persistence on Restart is Handled
Persistence is handled at two levels:
1. **Job Queue**: Redis acts as the queue store for BullMQ. Using Redis persistence (RDB/AOF), all scheduled, delayed, and active jobs are recovered safely upon restart. Even if the Node process dies, jobs remain in Redis and will be picked up once the worker starts again.
2. **Relational Data**: PostgreSQL acts as the source of truth for campaign metadata, user information, and long-term history.

### How Rate Limiting & Concurrency are Implemented
- **Rate Limiting**: Before a worker dispatches an email, it checks a Redis key tracking the number of emails sent by that user in the current hour. If the limit is reached, the job is not processed immediately; instead, it is pushed back into the delayed queue to be processed in the next hour.
- **Concurrency**: BullMQ workers are configured to run with a specific concurrency factor (`WORKER_CONCURRENCY`). This allows the node process to handle multiple dispatch routines concurrently in an event-driven, non-blocking manner.

## Setup Instructions

### Prerequisites
- Node.js (v18+)
- PostgreSQL (Running on port 5432)
- Redis (Running on port 6382 as configured)
- Elasticsearch (Running on port 9200)

### 1. Ethereal Email Setup
Ethereal is a fake SMTP service used for testing.
1. Go to [Ethereal Email](https://ethereal.email/) and click "Create Ethereal Account".
2. Note down the generated Username and Password.
3. You will place these in your backend `.env` file as `ETHEREAL_USER` and `ETHEREAL_PASS`.

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Update `backend/.env` with your details:
```env
PORT=3001
DATABASE_URL=postgresql://user:pass@localhost:5432/db
REDIS_URL=redis://localhost:6382
ELASTICSEARCH_NODE=http://localhost:9200
WORKER_CONCURRENCY=5
FRONTEND_URL=http://localhost:3000
ETHEREAL_USER=your_ethereal_user
ETHEREAL_PASS=your_ethereal_password
```
Apply migrations and start:
```bash
npx prisma db push
npx prisma generate
npm run dev
```

### 3. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
```
Update `frontend/.env` with your details:
```env
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your_google_client_id
```
Start the frontend:
```bash
npm run dev
```

## Assumptions, Shortcuts, & Trade-offs
- **Fake SMTP**: Used Ethereal email instead of a real provider (like Sendgrid/AWS SES) to simplify local testing and prevent spam during development.
- **Single Monolith Worker**: For simplicity, the API server and BullMQ worker run in the same Node.js process. In a true production environment, the worker would be decoupled into a separate microservice.
- **Elasticsearch Dependency**: Assumed Elasticsearch is available for advanced analytics, though a simplified version could run purely on Postgres using `ILIKE` queries to reduce infrastructure overhead.
- **In-Memory Rate Limiting**: The rate limiter uses a basic Redis counter. A more advanced Sliding Window algorithm could be implemented for stricter enforcement.
