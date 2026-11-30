# CLAUDE.md — wohnnormade-client-v2

Frontend for **Wohnnomade** (https://wohnnomade.com): landlords report problem tenants, search reports, contact the reporting landlord, and manage their profile. German-first, English second. Backend: `../wohnnormade-api` (Express + Prisma), see its CLAUDE.md.

## Working rules (apply to every task)

- **Plan first.** Anything bigger than a small fix (new flow, new page, cross-repo change): explore read-only, present a plan, wait for approval, then implement.
- **No code comments** in new or changed code. Leave existing comments alone unless asked.
- **No git actions.** Never branch, commit, push or stash. Leave changes uncommitted; the owner handles git.
- **Production is off-limits.** Never point a local build or script at the production API with real data changes. Never run anything against Railway.
- **Resend quota.** The free plan allows 100 emails a day and 3,000 a month. Flows that send email (register, login while unconfirmed, resend code, forgot password, contact reporter) should be tested against an API started with a dummy `RESEND_API_KEY`. Ask before sending a real email.
- **Captcha.** Locally use Cloudflare's always-pass site key `1x00000000000000000000AA` (with the matching API test secret). Never try to solve or bypass a real captcha.
- **Don't touch the owner's running dev servers** (client :3000, API :3001). Start test servers on other ports and stop them when done.
- **Never run a second Next process in this folder** (`next dev`, `next build` or `next start`) while the owner's dev server is running. They share `.next`, and the running server ends up serving 404s for pages whose compiled files were replaced (this broke `/register` on :3000). For a test instance, copy the project to a scratch folder (without `node_modules`, `.next`, `.git`), symlink `node_modules`, and run it there.
- **Done means verified.** Run `npx tsc --noEmit` and `npm run lint` (and `npm run build` for routing/metadata changes), check the UI in a browser, and say plainly what was not tested.

## Commands

| Task | Command |
|---|---|
| Dev server (:3000) | `npm run dev` |
| Test instance (in a scratch copy, never in this folder) | `NEXT_PUBLIC_API_URL=http://localhost:3002/api npx next dev -p 3010` |
| Type check | `npx tsc --noEmit` |
| Lint (ESLint, next/core-web-vitals) | `npm run lint` |
| Production build | `npm run build` |
| Serve build | `npm run start` |

- There are no tests.
- `NEXT_PUBLIC_*` values are baked in at **build** time. `next start` ignores values you pass at runtime, so use `next dev` to test against another API.

## Stack

- Next.js **14.2.35** App Router, React 18, TypeScript strict, path alias `@/*` → `src/*`.
- Tailwind CSS 3 (custom palette, see Styling).
- i18next + react-i18next (`de` default, `en`).
- react-datepicker + date-fns, react-icons, react-markdown (legal pages), jsPDF (tenant report PDF).
- Cloudflare Turnstile (sign-up captcha), OpenStreetMap Nominatim (location autocomplete, no key).
- `next-auth` is installed but **not used**. Auth is custom (see Auth). Don't build on next-auth.

## Structure

```
src/
├── app/                 routes (App Router); page.tsx per route, *Client.tsx / *Content.tsx for client UI
├── components/
│   ├── auth/            ProtectedRoute
│   ├── common/          Navbar, Footer, Button, SearchTenant, TenantPreview, LocationAutocomplete,
│   │                    LanguageSelector, DocumentPageLayout, TurnstileWidget  (barrel: index.ts)
│   ├── forms/           Login, Register, VerifyEmail, ForgotPassword, ResetPassword, ReportTenant,
│   │                    TenantEdit, ContactReporter  (barrel: index.ts)
│   ├── profile/         UserProfile
│   ├── icons/           custom icons
│   └── providers/       I18nProvider
├── context/             AuthContext, TenantContext, LanguageContext
├── services/            API layer: auth, tenant, user, communication, location (barrel: index.ts)
├── types/               auth.ts, tenant.ts (barrel: index.ts)
├── utils/               api, validation, date, tenantPdf, violationTypeTranslation
└── i18n/                index.ts + locales/en.json, de.json
```

## Routes

| Route | Access | Page type |
|---|---|---|
| `/` | public | server page + `HomeContent` |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | public | server page (metadata, noindex) + form component |
| `/landlord/[id]` | public page, `ProtectedRoute` inside the client part | server `generateMetadata` + `LandlordDetailsClient` |
| `/tenant/[id]` (edit) | `ProtectedRoute` inside the client part | server `generateMetadata` + `TenantEditClient` |
| `/contribute`, `/profile` | `ProtectedRoute` | server page |
| `/search`, `/communications`, `/communications/thread/[threadId]` | `ProtectedRoute` | `"use client"` page |
| `/contribute/success`, `/tenant-preview` | public | client / server wrapper |
| `/privacy-policy`, `/terms-of-use` | public | server page + markdown from `public/documents/` |

- SEO: `layout.tsx` sets German defaults and the title template `%s | Wohnnomade`; `robots.ts` disallows private routes; `sitemap.ts` and `opengraph-image.tsx` exist.

## Page pattern

- `page.tsx` stays a **server component** that exports `metadata` or `generateMetadata`: German titles, `robots: { index: false, follow: false }` for private pages.
- Interactive UI goes in a separate `"use client"` component.
- Protected content is wrapped in `<ProtectedRoute>`. It shows a lock message and redirects to `/login` after 2 s when logged out.
- Full-screen forms use `flex items-center justify-center min-h-screen pt-28 pb-12` because the fixed navbar is `h-20`. `globals.css` sets `scroll-padding-top: 6rem`.

## Data layer (`src/utils/api.ts`, `src/services/*`)

- All API calls go through `apiFetch<T>(endpoint, init)`:
  - it builds the URL with `getApiUrl()`;
  - it sends `Accept-Language` with the current site language (`i18n.language`), so the API sends code and reset emails in that language;
  - it unwraps the envelope `{ result, status, error }` and returns `result`;
  - on a non-2xx response it throws `ApiError(message, status, code)`, where `code` is the API's `internal_code`.
- Services are classes with static methods. Protected calls add `AuthService.getAuthHeaders()` (Bearer token from the cookie).
- **Showing errors:** `getErrorMessage(err, t, "some.fallbackKey")` translates `apiErrors.<code>` and otherwise uses the fallback.
  - In components that fetch on mount, store the raw error (`unknown`) in state and translate it at render.
  - Don't store translated strings, and don't put `t` in effect deps; otherwise a language switch refetches.
- A `204` returns `undefined`.
- Location autocomplete calls Nominatim directly from `services/location.ts`. Keep requests debounced.

## Auth

- Custom JWT auth: the API returns `{ user, token }` from login and verify-email.
- `AuthService.setAuthData` stores the cookies `auth_token` and `auth_user` (`SameSite=Lax`, not httpOnly). **They expire with the JWT (24 h)**, read from its `exp` claim.
- `AuthContext` (`useAuth()`): `user`, `isAuthenticated`, `isLoading`, `login`, `register` (returns the email; **no** login), `verifyEmail`, `resendVerification`, `logout`.
- **Session expiry:**
  - `apiFetch` dispatches `SESSION_EXPIRED_EVENT` on `401 missing_token`.
  - `AuthContext` then clears the cookies and redirects to `/login?sessionExpired=1`.
  - `401 invalid_credentials` (wrong password) does not log out.
- **Email verification:**
  - After register, `RegisterForm` shows `VerifyEmailForm` with the email held in component state (never in the URL).
  - `LoginForm` shows the same form when login fails with `ApiError.code === "email_not_verified"` (the API has already sent a code).
  - `VerifyEmailForm`: 6-digit input, resend button with a 60 s countdown (mirrors the API's limit).
  - A correct code logs the user in.

## Contexts and hooks

- Provider order (in `src/app/layout.tsx`): `I18nProvider` → `LanguageProvider` → `AuthProvider` → `TenantProvider`, then Navbar, page and Footer.
- Functions exposed by contexts are wrapped in `useCallback` with stable deps, so consumers can list them in effect deps without loops.
- Respect `react-hooks/exhaustive-deps`; fix the dependency, don't disable the rule. Wrap fetchers in `useCallback` and depend on IDs, not objects.

## i18n (`src/i18n`)

- Every user-facing string goes through `t()`. Add each key to **both** `en.json` and `de.json`; they must keep identical key sets.
- Top-level namespaces: `navigation`, `language`, `common`, `footer`, `auth`, `captcha`, `apiErrors`, `login`, `forgotPassword`, `resetPassword`, `register`, `verifyEmail`, `home`, `contribute`, `contributeSuccess`, `search`, `tenantPreview`, `violationTypes`, `editTenant`, `profile`, `contactReporter`, `communications`, `landlordDetails`, `validation`.
- `apiErrors.<internal_code>` must cover every API error code. A new code in the API means a new key here, in both languages.
- German is the default and the fallback. Language is changed through `LanguageContext.changeLanguage` and stored in `localStorage` (`i18nextLng`). The detector has `caches: []` on purpose: with `lng: "de"` a caching detector would write "de" back at init and reset the choice on reload. `LanguageProvider` restores the saved language in a `setTimeout` after mount; switching inside the mount effect leaves the components already on the page untranslated under StrictMode.
- Server-side metadata strings are hard-coded German.

## Styling (Tailwind)

- `tailwind.config.ts` sets `theme.colors` directly, so it **replaces Tailwind's default palette**. Only these colors exist:
  - `white`, `black`, `gray` (single value `#707070`, no shades)
  - `orange`, `orangeDark`, `orangeLight`, `orangeDisabled`
  - `blueLight`, `blueDimmed`, `blueDark`
  - `purple`, `purpleDdark`
  - `green` (`DEFAULT`, `100`)
  - `red` (`100`, `400`, `500`, `700`)
  - `yellow` (`400`)
- Classes like `bg-gray-100`, `text-gray-700`, `border-green-400` or `text-orange-500` **produce no CSS**, and nothing warns about it. Use the colors above, or add a color to the config first.
- Brand colors: `orange` for primary actions and headers, `orangeDark` for hover, `blueDark`/`blueLight` for text and the navbar.
- Fonts: the body uses Inter via `next/font`. The `font-Montserrat` utility exists, but the `font-face` rule in `globals.css` is invalid (missing `@`, and its src is a CSS URL), so it falls back to the default font.

## Forms and validation

- Client-side checks live in `src/utils/validation.ts` and return translated messages (`validation.*`).
- The register password rule is stricter than the API: it needs a special character from `@$!%*?&`. Use a password like `Test-Pass-1!` in tests.
- Captcha: `TurnstileWidget` (ref with `reset()`), site key from `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Its token is sent as `captchaToken` on register.

## Environment

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | API base incl. `/api`; default `http://localhost:3001/api` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile site key; test key `1x00000000000000000000AA` always passes |

`.env` is gitignored; `.env.example` lists the keys.

## Code style (ESLint-enforced)

- Semicolons, spaces inside braces (`{ a }`), newline at end of file.
- `@/` imports; PascalCase component files, camelCase utils/services; default export for components, re-exported through the folder `index.ts`.
- Typed props via `interface XxxProps`. No `any` in new code.

## Cross-repo contract (keep in sync with the API)

- Changing a request or response shape means updating: the API request/response types, the Joi schema and Swagger, plus `src/types/*` and the matching `src/services/*` here.
- Response envelope `{ result, status, error: { status, message, internal_code } }`; a falsy result → 204.
- JWT payload `{ userId }`, 24 h, sent as `Authorization: Bearer <token>`.
- Email-verification limits come from the API: code valid 15 min, 5 tries, 60 s between sends, 5 sends per 24 h.

## Dependencies

- Remaining `npm audit` findings need Next 15.5+/16 and i18next 26+. That major upgrade has been postponed; don't start it without a plan.

## Known issues (not fixed yet)

- **Date of birth is corrupted on save** for users west of UTC. `TenantEditForm` loads the UTC date into a local `Date` (shown one day early), then saves the local day as UTC midnight. Saving any field moves the stored date back one day, again on every save. Tenant preview shows the same wrong date. UTC+ users (Germany) are not affected.
- Hard-coded English in German UI:
  - `ReportTenantForm` placeholders ("Enter stadt", "Select geburtsdatum").
  - Communications list ("1 conversation", "1 message").
  - Tenant preview and thread timestamps use the US format (`11/27/2026, 10:13 AM`).
- No custom `not-found` page: unknown URLs show Next's default English 404 with no footer.
- The mobile menu (hamburger) icon is not a `<button>`, so keyboard and screen-reader users can't open it.
- `/tenant-preview` gets the whole tenant record, including the reporter's email, through the URL query (browser history and logs).
- The profile page doesn't show saved changes until reload.
- `sitemap.ts` and `landlord/[id]` `generateMetadata` fetch `/users` without a token. Those routes now require auth, so the sitemap has no landlords and landlord pages get the fallback title.
- Name validation (`^[a-zA-Z\s]+$`) rejects umlauts and other non-ASCII letters (e.g. "Müller").
- Several components use Tailwind classes outside the palette (e.g. `bg-gray-100`, `text-gray-600/700/800`, `text-orange-500`, `border-green-400` in `VerifyEmailForm`, `ProtectedRoute` and form wrappers). They render unstyled.
- `src/i18n/README.md` may be outdated; this file and the code are the source of truth.
