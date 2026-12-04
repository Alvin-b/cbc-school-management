# Administrator accounts

Administrators can create an account from the sign-in page. Registration accepts a name, email, and password of at least 12 characters; it creates a separate Starter Trial school tenant and signs the new administrator in. Email addresses are normalized to lowercase and must be unique.

## Security and storage

The Worker hashes administrator passwords with PBKDF2-SHA-256 and a per-account random salt before writing them to D1. Plaintext passwords are never stored or sent in the frontend build. The browser receives a random HttpOnly session cookie, while D1 stores only the SHA-256 hash of that session token. HTTPS requests use Secure cookies; local HTTP development uses SameSite=Lax cookies.

The `admin_accounts` and `admin_account_sessions` tables are created automatically during Worker API initialization. To initialize a local D1 database explicitly, run:

```bash
npm run db:local
```

For production, bind the Worker to a persistent D1 database and deploy the updated Worker and assets. Registration is available to visitors by design; each new account receives a separate tenant, and all school-data queries remain scoped to that tenant.

## Important current limitations

Email ownership is not verified because the project has no email-delivery/verification integration. A registrant should use an email address they control. Password recovery and administrator password-change UI are not implemented yet. Before a broad public launch, consider adding email verification, recovery, registration abuse/rate protections, and a way to disable registrations if the product should be invitation-only.

Teachers retain their existing school-issued username/password login and first-login password-change workflow.
