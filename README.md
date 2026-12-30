# Techblogs — TechnologyTalents PWA

A standalone installable PWA archive for **https://technologytalents.blogspot.com/**.

## What is included

- Installable PWA manifest and service worker
- Responsive post archive with search, category filters and pagination (5 posts per page)
- Full post reader and Blogger Pages listing
- Offline app shell
- Blogger Atom JSON feed synchronizer
- Archive-preserving sync: new and updated Blogger entries are imported; entries missing from Blogger are **not deleted** from the local archive
- GitLab CI deployment to Cloudflare Pages using Wrangler
- No GitHub Actions workflow is included. GitHub is used as the source repository; GitLab CI handles deployment.

## Project layout

```text
technologytalents-pwa/
├── .gitignore
├── .gitlab-ci.yml
├── README.md
├── package.json
├── manifest.webmanifest
├── index.html
├── styles.css
├── app.js
├── sw.js
├── offline.html
├── download.html
├── _headers
├── robots.txt
├── 404.html
├── data/
│   ├── posts.json
│   └── pages.json
├── icons/
│   ├── icon-192.png
│   ├── icon-512.png
│   └── maskable-512.png
├── downloads/
│   └── README.txt
└── scripts/
    └── sync-blogger.mjs
```

## 1. Upload this project to GitHub

1. Download and extract the ZIP.
2. Open your GitHub repository: `https://github.com/jobsfortechwhiz/technologytalents-pwa`
3. Choose **Add file → Upload files**.
4. Upload the *contents* of the extracted folder (not the outer folder itself).
5. Commit the files to the `main` branch.

There is deliberately no `.github/workflows/` directory, so GitHub Actions will not run or block this repository.

## 2. Import the GitHub repository into GitLab

In GitLab, use **New project → Import project → Repository by URL** (or the GitHub importer, if available), and import:

`https://github.com/jobsfortechwhiz/technologytalents-pwa`

Keep `main` as the default branch. Do not add a GitHub Actions workflow. The deployment pipeline is defined in `.gitlab-ci.yml`.

If you already have a GitLab project for this app, import into a new/empty project or use GitLab's repository mirroring settings as appropriate. Avoid overwriting a project containing work you need.

## 3. Add Cloudflare variables in GitLab before the first deployment

In the GitLab project, open **Settings → CI/CD → Variables** and add:

| Variable | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Your Cloudflare API token with permission to deploy to Cloudflare Pages |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID |
| `CF_PAGES_PROJECT_NAME` | `technologytalents-pwa` |

Mark the API token **Masked** and **Protected** if the `main` branch is protected. The variable names must match exactly.

The Cloudflare Pages project must already exist and its project name must match `CF_PAGES_PROJECT_NAME`.

The pipeline uses Node.js 22, syncs Blogger content, then deploys the `public/` directory to Cloudflare Pages. It runs on pushes to `main`.

## 4. Add your signed APK

The download page is already included. It expects this exact file:

`downloads/technologytalents.apk`

Copy your signed APK into the `downloads/` folder before committing it. The APK is intentionally not included in this source ZIP.

**Cloudflare Pages has a per-file asset size limit.** If the APK exceeds the limit shown in your Cloudflare account, host the APK separately and change the link in `download.html` to its direct download URL.

Do not upload your keystore or signing passwords to GitHub or GitLab.

## 5. Blogger content sync

The sync script reads:

- `https://technologytalents.blogspot.com/feeds/posts/default?alt=json&max-results=500`
- `https://technologytalents.blogspot.com/feeds/pages/default?alt=json&max-results=500`

It writes the imported archive to `public/data/posts.json` and `public/data/pages.json`.

The merge is based on Blogger entry IDs. Existing entries are retained if Blogger no longer returns them, so deleting a Blogger post/page does not automatically erase the archived copy. Updated entries replace their older archived version.

The first successful GitLab pipeline will populate the archive. Until then, the app displays an empty-archive message rather than invented/demo posts.

To test the sync locally with Node.js 22 or later:

```bash
npm run sync
```

## 6. Deployment result

After the first successful pipeline, the site will be available at the Cloudflare Pages URL for the `technologytalents-pwa` project, normally:

`https://technologytalents-pwa.pages.dev/`

The APK page is:

`https://technologytalents-pwa.pages.dev/download.html`

The final URL depends on the Cloudflare Pages project/domain configured in your account.
