# Copy-paste brief for Google AI Studio

Paste this into the Gemini chat that is building the ElimuTrack teacher app.
The full field-by-field reference is `docs/TEACHER_API.md`.

---

Build the ElimuTrack teacher app against this existing API. Do not create a
separate backend. Do not use the old `teacher-mobile` project.

**API base URL**

```
https://site-4457d1964dd64e19ba7fec208a2066ee.freebuff.page
```

The backend is live. Every path below starts with `/api`.

**Authentication**

1. Sign-in screen: username and password only. Accounts are created by a school
   administrator; there is no teacher self-registration.
2. `POST /api/auth/login` with:

```json
{ "username": "alvina", "password": "..." }
```

3. The response contains `token`, `role`, `tenant`, `services`, `streams`,
   `staff` and `staff.mustChangeLogin`.
4. Store `token` in `sessionStorage`. Send it on every later request:

```
Authorization: Bearer <token>
Content-Type: application/json
```

5. Use `credentials: "omit"` on every `fetch`. Do not use `credentials:
   "include"` and do not depend on cookies. The API is cross-origin from AI
   Studio and supports bearer tokens.
6. If `staff.mustChangeLogin` is true, show the change-login form and call
   `POST /api/auth/change-login` with `username`, `currentPassword` and
   `newPassword` (minimum 6 characters).
7. On app start with a stored token, call `GET /api/session`. If it returns
   `401`, clear the token and show sign-in.
8. Sign out with `POST /api/auth/logout`, then clear the token.

**Rules**

- `session.services` is the list of modules the admin granted. Hide every module
  not in that list. A denied call returns `403 SERVICE_DENIED`.
- `session.streams` is the list of classes the teacher may use. Never hardcode
  a class. A learner/class outside it returns `403 OUT_OF_SCOPE`.
- `session.role` is `teacher` for staff accounts. Admin-only actions are not
  part of this app.
- Errors return `{ "error": "...", "code": "..." }`. Show `error` to the user.
- `401 UNAUTHENTICATED` means sign in again.
- `403 MUST_CHANGE_LOGIN` means open the change-login screen.
- `403 SERVICE_DENIED` means hide/disable that module.
- Tokens last 7 days. There is no refresh endpoint.

**Endpoints to implement**

- `GET /api/learners?stream=` — roster
- `GET /api/marks?stream=&learner=` — marks
- `PUT /api/marks` — `{ "items": [{ "learnerId", "subjectId", "score" }] }`
- `GET /api/attendance?stream=&day=` — attendance (`YYYY-MM-DD`)
- `POST /api/attendance` — `{ "items": [{ "learnerId", "day", "status" }] }`;
  status is `present`, `absent` or `late`
- `GET /api/observations?stream=&day=`
- `POST /api/observations` — `{ "items": [{ "learnerId", "day", "note" }] }`
- `GET /api/schemes?stream=&subjectId=&term=`
- `POST /api/schemes` — one scheme row (fields below)
- `POST /api/schemes/bulk` — `{ stream, subjectId, term, rows: [...] }`
- `PUT /api/schemes` — same fields plus `id`
- `DELETE /api/schemes` — `{ "id": "..." }`
- `GET /api/lesson-plans` — returns `{ template, plans }`
- `POST /api/lesson-plans` — `content` is `{ [sectionKey]: text }`
- `PUT /api/lesson-plans` — same fields plus `id`
- `DELETE /api/lesson-plans` — `{ "id": "..." }`
- `GET /api/recordwork?stream=`
- `POST /api/recordwork` — fields below
- `PUT /api/recordwork` — same fields plus `id`
- `DELETE /api/recordwork` — `{ "id": "..." }`
- `GET /api/progress?stream=&learner=`
- `POST /api/progress` — `{ learnerId, day, stage, note?, subjectId? }`;
  stage is `Beginning`, `Developing`, `Secure` or `Exceeding`
- `DELETE /api/progress` — `{ "id": "..." }`
- `GET /api/timetable` — read-only
- `GET /api/dashboard?stream=`
- `GET /api/kicd?grade=Grade%207&subject=math` — curriculum designs
- `GET /api/resources?grade=Grade%207&subject=math`
- `GET /api/payments?stream=`
- `POST /api/payments` — `{ learnerId, amount, method, reference, day, note? }`
- `GET /api/whatsapp?learnerId=`
- `POST /api/whatsapp` — `{ learnerId, message }`
- `GET /api/broadsheet/csv?stream=` — CSV download, not JSON

**Scheme row fields**

`stream`, `subjectId`, `term`, `week`, `lesson`, `strand`, `subStrand`,
`outcomes`, `experiences`, `inquiry`, `resources`, `assessment`, `remarks`.

**Record-of-work fields**

`stream`, `subjectId`, `day`, `topic`, `term`, `strand`, `subStrand`,
`workCovered`, `schemeId`, `lessonPlanId`, `week`, `lesson`, `classSize`,
`absences`, `homework`, `remarks`.

**Subject IDs**

Primary: `math_p`, `eng_p`, `kis_p`, `env_p`, `rel_p`, `crt_p`.
JSS: `eng`, `kis`, `math`, `isci`, `sost`, `agri`, `ptech`, `arts`, `reled`.

**Important scope limit**

The current `/api/progress` endpoint is manual stage + note. It does **not**
accept a rubric, descriptor or numeric rubric total. Do not invent a rubric
scoring formula in this app yet. Build the manual progress form now; I will
specify the rubric workflow separately.

**Screens**

Use the existing ElimuTrack look: dark navy/teal, a class selector at the top,
the teacher's name and current term, then tiles for Register, Marks, Lesson
Plan, Observation and Schemes. Bottom navigation: Today, Register, Marks,
Services, Me. The working class picker must come from `session.streams`.

Start by wiring sign-in, `GET /api/session`, the class picker and the dashboard.
After each screen, check that the request path, method and body match this
brief.
