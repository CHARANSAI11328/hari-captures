# Hari Captures Admin CMS — Supabase Setup (2 minutes)

Your existing website files (`index.html`, `portfolio.html`, `services.html`, `about.html`, `reviews.html`, `enquire.html`, `studio.css`, `studio.js`) were left **completely untouched**.

## 1. Create a Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** in your Supabase dashboard.
3. Copy and paste the full contents of [`supabase-setup.sql`](supabase-setup.sql) and click **Run**.
   - Creates tables: `site_settings`, `portfolio_categories`, `media_items`, `services`, `reviews`
   - Creates public Storage bucket: `studio-media`
   - Enables Row Level Security (public read, admin-only write)
   - Seeds your current website's photos, categories, services, and contact details

## 2. Create Your Single Admin Login
1. In Supabase Dashboard, go to **Authentication → Providers → Email**.
   - Keep **Email** enabled.
   - Disable **Enable Sign Ups** (under Authentication → Sign In / Providers or General settings) so only you can access the CMS.
2. Go to **Authentication → Users → Add user → Create new user**.
   - Enter your admin email and a strong password, and check **Auto Confirm User**.

## 3. Connect the Website
1. In Supabase Dashboard, go to **Project Settings → API**.
2. Copy your **Project URL** and **anon public** key.
3. Paste them into [`supabase-config.js`](supabase-config.js):
   ```js
   window.HC_SUPABASE_CONFIG = {
     url: 'https://YOUR-PROJECT.supabase.co',
     anonKey: 'YOUR_ANON_PUBLIC_KEY',
     bucket: 'studio-media'
   };
   ```

## 4. Open the Admin CMS
- Run `Start Hari Captures.cmd` (or `python studio.py`).
- Click the subtle **Admin** link in the website footer, or visit:
  `http://127.0.0.1:8765/admin.html` (or `/admin`)
- Sign in with the admin email and password you created in step 2.

Everything you update in the CMS syncs live to the website automatically via `cms-sync.js` while keeping the exact design and layout of Hari Captures.
