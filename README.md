# InkSpace — GitHub-backed blogging site

A beginner-friendly static blog with HTML/CSS/JavaScript, Firebase Authentication (email/password only), GitHub as the article file store, and a Cloudflare Worker as a secure publishing API. It does **not** use Firebase Firestore or Firebase Storage.

## Architecture
- GitHub Pages hosts the frontend.
- Firebase Authentication registers/signs in users and sends email verification.
- Cloudflare Worker verifies Firebase ID tokens and keeps the GitHub token secret.
- Each article is stored as `posts/<slug>.json` in your GitHub repository.
- Verified registered users can publish; only the author can edit/delete their articles.

## 1. Create Firebase Authentication
1. Create a Firebase project at https://console.firebase.google.com/.
2. Add a Web App and copy its config into `app.js`.
3. Authentication → Sign-in method → enable Email/Password.
4. Authentication → Settings → Authorized domains: add `localhost` for local testing and your GitHub Pages host (e.g. `YOURNAME.github.io`) after deploying.
5. No Firestore database and no Firebase Storage are needed.

## 2. Create GitHub repository
1. Create a public repository named `inkspace-blog`.
2. Upload `index.html`, `style.css`, `app.js`, `README.md`, and the `posts/` folder (include `.gitkeep`). Do not upload the `worker/` folder to the Pages root unless you want it there; it can remain in the repo under `worker/`.
3. In Settings → Pages, deploy from `main` and `/(root)`.

## 3. Configure and deploy the Worker
You need Node.js installed on your computer for this section.

1. Install Node.js LTS from https://nodejs.org/.
2. Open a terminal in the `worker` folder and run:
   ```bash
   npm install
   npx wrangler login
   ```
3. Edit `worker/wrangler.toml`: set `FIREBASE_PROJECT_ID`, `GITHUB_OWNER`, `GITHUB_REPO`, and `GITHUB_BRANCH`.
4. Create a GitHub fine-grained personal access token for **only** your blog repository. Give it Repository permissions → Contents: Read and write. Do not give it broader permissions than needed.
5. Store it as a Cloudflare Worker secret (never in frontend files):
   ```bash
   npx wrangler secret put GITHUB_TOKEN
   ```
   Paste the token when prompted.
6. Deploy:
   ```bash
   npx wrangler deploy
   ```
7. Copy the Worker URL, such as `https://inkspace-publishing-api.YOUR-SUBDOMAIN.workers.dev`, into `API_BASE` in the root `app.js`.
8. Commit and push the updated `app.js` to GitHub. Wait for GitHub Pages to redeploy.

## 4. Add the first posts folder
Create a `posts` directory in the repository and add an empty `.gitkeep` file. The Worker writes article JSON files into this folder.

## 5. Test
1. Open your Pages website.
2. Register with an email and password. The app sends an email verification link.
3. Verify the email, then log in again.
4. Click “Write an article” and publish.
5. Check GitHub → `posts/`: a new JSON article file should appear.
6. Test editing and deleting your own article.
7. Register a second test account and confirm it cannot edit/delete the first account's post.

## Important security notes
- Never put `GITHUB_TOKEN` in `app.js`, HTML, CSS, or the public GitHub repository.
- The Worker verifies Firebase ID tokens using Google's published signing keys, checks the project issuer/audience, and requires `email_verified`.
- Firebase client configuration is intended for web apps; it is not an admin credential. The GitHub token is the secret.
- Public posts are readable because the repository is public. Do not store private messages or personal information in article files.
- This starter has basic abuse protection only. Before opening registration widely, add rate limiting, moderation/reporting, and a stronger spam-prevention plan.
- GitHub is a file-based content store, not a database. This design is best for a small learning project, not a high-traffic multi-author publishing platform.

## Troubleshooting
- `Could not load articles`: check that the Worker URL is correct, Worker is deployed, GitHub repository is public, and `posts/` exists.
- `401`: check Firebase project ID in `wrangler.toml`, verify email, and log in again.
- `403` from GitHub: check the fine-grained token's repository selection and Contents read/write permission.
- CORS issue: ensure the browser is calling the deployed Worker URL, not a placeholder.
- Firebase unauthorized domain: add your exact GitHub Pages hostname in Firebase Authentication → Settings → Authorized domains.
