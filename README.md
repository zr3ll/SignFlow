# SignFlow

**A workflow-based electronic signature system for university student requests.**
Graduation Project — Faculty of Information Technology, Applied Science Private University.

Students submit requests online (sick leave, credit overload, late add/drop, exam postponement, official letters).
SignFlow routes each request to the right approvers in order, collects their signatures after a one-time-code check,
and produces a final PDF that is digitally signed and carries a QR code anyone can scan to verify it.

---

## Quick start on Windows

Double-click **`install-and-run.bat`**. It installs Node.js and PostgreSQL if they are missing (click **Yes** when Windows asks),
sets everything up and opens SignFlow at **http://localhost:4000**. After that, start it any time with **`start-signflow.bat`**.

> The ready-built web app is in `client/dist`, so `start-signflow.bat` needs only Node.js and PostgreSQL.
> If you change the React code, run `npm run dev` (development mode, port 5173). If Windows says
> *"An Application Control policy has blocked this file"*, Smart App Control is blocking Vite's build tool;
> turn Smart App Control off (Windows Security → App & browser control) or build the client on another computer.

## 1. What you need to install (once)

| Tool | Version | Download |
|---|---|---|
| **Node.js** | 20 LTS or newer | https://nodejs.org (choose "LTS") |
| **PostgreSQL** | 16 (15+ works) | https://www.postgresql.org/download/windows/ |
| **VS Code** (editor) | latest | https://code.visualstudio.com |

When the PostgreSQL installer asks for a password for the `postgres` user, use **`postgres`**
(or remember the one you choose; see step 2). Keep the default port **5432**. You do not need Stack Builder.

> Alternative: if you have Docker Desktop, run `docker compose up -d` in this folder instead of installing PostgreSQL.

## 2. First-time setup

1. Open this folder in VS Code (**File → Open Folder… → SignFlow**).
2. Open a terminal (**Terminal → New Terminal**) and run:

   ```bash
   npm run setup
   ```

   This installs everything, creates `server/.env`, creates the `signflow` database, builds the tables and loads the demo data.
   It takes a few minutes the first time (it also downloads the Chrome engine used to make PDFs).

3. **If your PostgreSQL password is not `postgres`:** open `server/.env`, change the password inside
   `DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/signflow?schema=public"`, save, and run `npm run setup` again.

## 3. Run it

```bash
npm run dev
```

Then open **http://localhost:5173** in your browser. Stop it with `Ctrl + C`.

### Demo accounts

Every account uses the password **`Password123!`**. On the login page you can also click a demo account to fill it in.

| Who | E-mail | Role in the workflows |
|---|---|---|
| Student | `ali.hassan@std.asu.edu.jo` | Computer Science, advisor Dr. Ahmad |
| Student | `mariam.yousef@std.asu.edu.jo` | Software Engineering, advisor Dr. Lina |
| Student | `hamza.qasem@std.asu.edu.jo` | Cybersecurity, advisor Dr. Nour |
| Advisor / instructor | `ahmad.khalil@asu.edu.jo` | Dr. Ahmad Khalil |
| Advisor / instructor | `lina.haddad@asu.edu.jo` | Dr. Lina Haddad |
| Head of CS | `omar.nasser@asu.edu.jo` | Dr. Omar Nasser |
| Head of SE | `sara.mansour@asu.edu.jo` | Dr. Sara Mansour |
| Head of Cybersecurity + advisor | `nour.abbadi@asu.edu.jo` | Dr. Nour Abbadi |
| Dean of the Faculty | `khaled.saleh@asu.edu.jo` | Prof. Khaled Saleh |
| Dean of Admission & Registration | `rania.odeh@asu.edu.jo` | Prof. Rania Odeh |
| Registrar | `registrar@asu.edu.jo` | Mr. Yousef Hamdan |
| Super admin | `admin@asu.edu.jo` | manages users, forms, workflows |

**One-time codes:** in development no e-mail server is configured, so the 6-digit code is shown on screen
(blue box "Development mode: your code is …") and printed in the terminal. To send real e-mails, fill the `SMTP_*` values in `server/.env`.

### A 3-minute demo

1. Log in as **Ali** (student) → **New request → Credit Overload Request** → fill it in → **Submit request**.
2. Log in as **Dr. Ahmad** → **Inbox** → open the request → **Approve & sign** → **Send code** → type the code.
   (Try **Return for correction** once to see the student fix and resubmit it.)
3. Approve as **Dr. Omar** (head of department), then as **Prof. Rania** (Dean of Admission and Registration).
4. Back as **Ali**: the request is **Approved** → **Download signed PDF**.
5. Open the verification link under the PDF's QR code to see the **Authentic document** page, and upload the PDF
   there to prove it was not modified. To scan the QR code with a phone on the same Wi-Fi, set
   `APP_URL="http://YOUR-PC-IP:5173"` in `server/.env` (find the IP with `ipconfig`), restart, and approve a new request.
6. Log in as **admin** to see **Reports**, the **Audit trail** (with its integrity check), the **Workflow builder** (drag steps to reorder) and the **Form editor**.

To start again from clean demo data: `npm run db:reset`.

## 4. Features (mapped to the GP1 report)

| Report requirement | Where in SignFlow |
|---|---|
| FR-01–04 Login, OTP, password reset, role-based access | `server/src/routes/auth.js`, `middleware/auth.js` |
| FR-05–13 Form catalogue, pre-filled forms, validation, attachments, drafts, tracking, resubmit, cancel, download | Student portal: `client/src/pages/FormCatalog.jsx`, `RequestForm.jsx`, `RequestDetail.jsx` |
| FR-14–20 Inbox, review, approve & sign with OTP, reject, return, signature pad, delegation | Faculty portal: `Inbox.jsx`, `RequestDetail.jsx`, `MySignature.jsx`, `Delegations.jsx` |
| FR-21–25 Workflow routing engine (advisor, department head, role, fixed user, form-chosen faculty), overdue reminders | `server/src/services/workflow.js`, `services/reminders.js` |
| FR-26–29 Final PDF, QR code, digital signature (PKCS#7), SHA-256 hash, public verification | `server/src/services/pdf.js`, `signer.js`, `routes/verify.js`, `client/src/pages/Verify.jsx` |
| FR-30–33 User management, CSV import, roles, departments, versioned forms, drag-and-drop workflow builder | `client/src/pages/admin/*`, `server/src/routes/admin/*` |
| FR-34–36 E-mail + in-app notifications, append-only hash-chained audit log, reports | `services/notify.js`, `services/audit.js`, `admin/AuditLog.jsx`, `admin/Reports.jsx` |
| NFR-07 Arabic / English with right-to-left layout | language button in the top bar; Arabic labels on every form and on the PDF |

## 5. Project structure

```
SignFlow/
├─ server/                 Node.js + Express REST API
│  ├─ src/
│  │  ├─ routes/           API endpoints (auth, forms, requests, inbox, signatures, verify, admin/…)
│  │  ├─ services/         workflow engine, PDF + signing, OTP, audit, notifications, storage
│  │  ├─ middleware/       authentication, uploads
│  │  ├─ app.js, index.js  Express app and server start
│  ├─ db/migrations/       database schema (Knex)
│  ├─ db/seeds/            demo data: users, departments, 5 forms and their workflows
│  ├─ tests/               automated API tests (Jest + Supertest)
│  └─ storage/             uploaded files, signatures, signed PDFs, signing certificate (created at run time)
├─ client/                 React + Vite + Tailwind CSS web app
│  └─ src/pages/           student, faculty and admin screens
├─ scripts/setup.js        one-command setup
├─ docs/                   screenshots and a sample signed PDF
└─ docker-compose.yml      optional PostgreSQL in Docker
```

## 6. Useful commands

| Command | What it does |
|---|---|
| `npm run setup` | First-time install, database creation and demo data |
| `npm run dev` | Runs the API (port 4000) and the web app (port 5173) together |
| `npm run db:reset` | Deletes all data and reloads the demo data |
| `npm test` | Runs the automated API tests on a separate `signflow_test` database (created automatically) |
| `npm run build` then `npm start` | Production mode: the API also serves the built web app on http://localhost:4000 (set `APP_URL=http://localhost:4000` in `server/.env`) |

## 7. Security notes

- Passwords are hashed with bcrypt; sessions use signed JWT tokens (8 hours).
- A signature is applied only after the approver enters a fresh one-time code; signature images are never sent to other users.
- Final PDFs are signed with a certificate the server creates on first start (`server/storage/certs/signflow.p12`).
  It is self-signed, so PDF readers show the signer as "not trusted" until the university replaces it with a certificate
  from an accredited authority (Electronic Transactions Law No. 15 of 2015). Any change to the file still breaks the signature.
- The audit log table rejects UPDATE and DELETE (database trigger), and every row stores the hash of the previous one.
- Five wrong passwords lock an account for 15 minutes; login, OTP and verification endpoints are rate-limited.

## 8. Troubleshooting

- **"Cannot connect to PostgreSQL"** — check PostgreSQL is running (Windows: Services → `postgresql-x64-16`) and the password in `server/.env`.
- **`npm` is not recognised** — restart VS Code after installing Node.js.
- **Port 4000 or 5173 already in use** — close the other terminal that is running SignFlow.
- **PDF generation fails** — run `npx puppeteer browsers install chrome` inside the `server` folder.
- **PowerShell says scripts are disabled** — in VS Code switch the terminal to *Command Prompt* (the `+` arrow → Command Prompt).
