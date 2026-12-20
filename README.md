# Woods Clinic website (MERN)

The Woods Clinic website plus a staff/admin panel.

| Part | What it uses |
|---|---|
| Website + admin panel | React 18 + Vite + React Router (`/client`) |
| API | Node + Express (`/server`) |
| Users, staff, appointments, blog categories, SEO settings | MongoDB (Mongoose) |
| Blog posts | **Markdown files in a folder** – `server/content/blog/<slug>.md` |
| Image uploads (blog covers and images in posts) | Cloudinary |

## 1. Set up

You need Node 18+ and MongoDB (local, or a free MongoDB Atlas cluster).

```bash
# API
cd server
cp .env.example .env      # then fill in the values (see below)
npm install
npm run seed              # creates the first admin + starter categories

# Website
cd ../client
npm install
```

Fill in `server/.env`:

- `MONGODB_URI`: your MongoDB connection string
- `JWT_SECRET`: a long random string. To make one, run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`: the first admin account, created by `npm run seed`
- `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET`: from your Cloudinary dashboard
- `SMTP_*`: sends the admin's 6-digit login code by email. **In development you can leave it empty**: the code is printed in the server console instead.

## 2. Run in development

Open two terminals:

```bash
cd server && npm run dev     # API on http://localhost:5000
cd client && npm run dev     # website on http://localhost:5173 (calls /api through a proxy)
```

- Website: http://localhost:5173
- Staff login: http://localhost:5173/staff/login
- Admin login (password + 6-digit code): http://localhost:5173/admin/login

## 3. Run in production (one server)

```bash
cd client && npm run build   # builds into client/dist
cd ../server && npm start    # Express serves the API and the built site
```

Set `NODE_ENV=production`, `SITE_URL=https://woodsclinic.online` and `CLIENT_ORIGIN=https://woodsclinic.online`, and put the app behind HTTPS (Nginx, a PaaS, etc.).

> **Blog files need persistent disk.** Posts are saved as files, so host on a VPS or anywhere with a persistent disk. Hosts with a temporary file system, such as Heroku or most serverless platforms, delete the files on restart. If you must use one, set `BLOG_DIR` to a mounted volume. Back up `content/blog` (or keep it in Git).

## How things work

### Roles and permissions

| Role | Default access |
|---|---|
| Admin | Everything, including SEO & settings. Signs in at `/admin/login` with password **and** an emailed code |
| Receptionist / Doctor | Appointments |
| Content editor | Blog posts and categories |

For non-admin staff, the admin can tick **Appointments**, **Blog posts** and **Staff & users** separately. Staff sign in at `/staff/login`; admins are sent to the admin login. The site always keeps at least one admin.

### Blog posts (files)

- Each post is one file: `server/content/blog/<slug>.md`, with YAML front matter (title, category, status, SEO fields) followed by the Markdown article.
- The admin editor creates, edits, renames (when the slug changes) and deletes these files. You can also add or edit `.md` files by hand or through Git. The server reads them on the next change or restart.
- Images uploaded in the editor go to Cloudinary (`woods-clinic/blog`), and the post stores the Cloudinary URL.
- Post HTML is cleaned on the server (sanitize-html), and only YouTube embeds are allowed.

### SEO

- **`/sitemap.xml`** is built live from published posts (index + "include in sitemap"), category pages and the main pages, so it updates whenever a post is published, edited or deleted.
- **`/robots.txt`** can be edited in *SEO & settings*. Turning "Allow search engines" off blocks everything.
- Each post has its own slug, SEO title, meta description, focus keyword, canonical URL, **index/noindex** and **follow/nofollow** settings.
- In production, Express adds the right `<title>`, description, canonical, robots and Open Graph tags to the HTML for each page. Search engines get them without running JavaScript.
- **Custom code** (header / body / footer) from *SEO & settings* is added to public pages only, never to the staff area.
- Outside links in posts can automatically get `rel="nofollow"` and open in a new tab.

### Security

- Passwords are hashed with bcrypt. Sessions use an httpOnly, SameSite=Lax cookie (Secure in production).
- The admin login code is hashed, expires after 10 minutes, and allows 5 tries.
- Logins and the public booking form are rate-limited. The booking form also has a hidden spam-trap field.
- File-based posts only accept safe slugs (`a-z`, `0-9`, `-`), so nothing can be written outside the blog folder.

## Editing site content

- Clinic phone, address, hours, social links, services, conditions and videos: `client/src/data/site.js`
- Photos: `client/public/images/`. Replace a file to change a photo, or point `IMG` in `site.js` at a Cloudinary URL. **Add Dr Mercy's photo** by setting `IMG.doctor`.
- Placeholders still to fill in: patient testimonials (only with permission), fees, homeopathy practitioner and qualification, parking and transport details, privacy policy and terms pages.

## API overview

| Method | Path | Who |
|---|---|---|
| POST | `/api/appointments` | Public (booking form) |
| GET/PATCH | `/api/appointments`, `/api/appointments/:id` | Appointments permission |
| GET | `/api/posts`, `/api/posts/by-slug/:slug`, `/api/categories` | Public |
| GET/POST/PUT/DELETE | `/api/posts/admin...` | Blog permission |
| POST/PUT/DELETE | `/api/categories...` | Blog permission |
| POST | `/api/uploads/image` (multipart field `image`) | Blog permission |
| GET/POST/PATCH/DELETE | `/api/users...` | Staff permission |
| GET/PUT | `/api/settings` | Admin |
| POST | `/api/auth/login`, `/api/auth/admin/login`, `/api/auth/admin/verify`, `/api/auth/logout` | — |
