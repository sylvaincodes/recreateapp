# Contributing to Recreate

Thanks for your interest in contributing. This guide covers the basics for local setup, changes, and pull requests.

## Before you start

- Read the [README](README.md) for project context and setup.
- Read [docs/SECURITY.md](docs/SECURITY.md) for security reporting. **Do not report vulnerabilities in public issues.**
- Be respectful and constructive in issues, discussions, and pull requests.

## Development setup

### Prerequisites

- Node.js 20+ (Node 22 recommended)
- pnpm 9.15.x
- Git

```powershell
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install
```

### Environment files

Copy the example files and fill in local values. Never commit real secrets.

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

Use the root `.env.example` and [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) for the full variable reference.

### Run locally

```powershell
pnpm dev
```

Useful commands:

```powershell
pnpm build
pnpm lint
```

## Making changes

1. **Create a branch** from `main`:
   ```powershell
   git checkout -b feat/short-description
   ```
2. **Keep changes focused.** Small, reviewable PRs are easier to merge.
3. **Follow existing patterns.** Match the structure, naming, and style of the surrounding code.
4. **Do not commit secrets.** No `.env` files, API keys, tokens, passwords, or private keys.
5. **Update docs** when behavior, setup, or env vars change.

## Commits and pull requests

- Write clear commit messages (example: `feat(api): add template slug validation`).
- In your PR description, include:
  - what changed
  - why it changed
  - how to test it
  - screenshots/video for UI changes
- Make sure `pnpm build` and relevant checks pass before requesting review.
- If a change is incomplete or risky, call it out clearly in the PR.

## Reporting bugs and requesting features

- Use GitHub Issues for bugs and feature requests.
- For bugs, include reproduction steps, expected behavior, actual behavior, and logs/screenshots when helpful.
- For security issues, use the private process in [docs/SECURITY.md](docs/SECURITY.md).

## Areas that need care

This project handles auth, payments, uploads, and AI-provider workflows. Please be extra careful with changes touching:

- authentication/authorization (`apps/api/src/auth`, guards, role checks)
- billing/credits/subscriptions
- webhooks and signature verification
- file uploads and storage
- environment/config handling

See [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md) for known blockers and risks.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
