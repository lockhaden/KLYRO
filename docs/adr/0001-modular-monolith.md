# ADR 0001: TypeScript modular monolith in one monorepo

Date: 2026-12-09. Status: accepted.

## Context

Tacticians Arena starts with no code and a small team. It needs a web app, an API, background jobs and a competition engine shared by two games.

## Decision

- One pnpm and Turborepo monorepo.
- Next.js for the web app, NestJS for the API and the worker, Prisma with PostgreSQL, Redis for queues and caching.
- The competition engine is a separate pure package so it can be tested without infrastructure.
- Sessions and auth live in the API, not in Next.js.

## Consequences

- One language and one deploy pipeline. Domain boundaries are enforced by Nest modules, not network calls.
- Splitting a module into its own service later stays possible because modules communicate through services and outbox events.
