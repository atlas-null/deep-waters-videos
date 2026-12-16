# Deep Waters Grappling – Practice Videos

The gym's practice videos at [videos.deepwatersgrappling.com](https://videos.deepwatersgrappling.com), newest first. Anyone can watch. Only the admin can add, edit or delete.

| Part | Service |
|---|---|
| Website (SvelteKit, built to static files) | GitHub Pages |
| Video list, admin login, two small server functions | Supabase |
| Video hosting | Mux. Older clips play from YouTube or Google Drive |

## Run it on your computer

Needs Node 24 or newer.

```sh
npm install
npm run dev      # local site, using the live video list
npm run check    # type check
npm test         # unit tests
npm run build    # what gets deployed, in build/
```

Logging in as admin on the local site changes the **live** list.

## Switching the live site to this version

Do these in order. The old site keeps working until step 4.

### 1. Update the database
In Supabase, open **SQL Editor → New query**, paste `supabase/2-mux.sql` and click **Run**.

For a brand-new Supabase project, run `supabase/1-setup.sql` first, create the admin user, turn off new sign-ups, and update `src/lib/config.ts` and `supabase/config.toml`.

### 2. Create the Mux keys
In the [Mux dashboard](https://dashboard.mux.com), under **Settings**:

1. **Access Tokens:** create a token with **Mux Video** read and write access. Keep its ID and secret.
2. **Webhooks:** create a webhook in the same environment, with this URL: `https://sgjezlsmbkiggjutyosj.supabase.co/functions/v1/mux-webhook`. Keep its signing secret.

### 3. Deploy the server functions
Run this from this folder, as someone with access to the Supabase project:

```sh
npx supabase login
npx supabase link --project-ref sgjezlsmbkiggjutyosj
npx supabase secrets set MUX_TOKEN_ID=... MUX_TOKEN_SECRET=... MUX_WEBHOOK_SECRET=...
npx supabase functions deploy
```

### 4. Publish the site
1. In the GitHub repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**. Until this is changed, GitHub would publish the source code instead of the built site.
2. Merge to `main` right after. `.github/workflows/deploy.yml` builds and publishes the site on every push to `main`.
3. Check that the custom domain is still filled in on the Pages settings.

### 5. Move the Google Drive clips to Mux
Copy `.env.example` to `.env` and fill it in. Then:

```sh
npm run import-drive                       # lists what's left, changes nothing
npm run import-drive -- --run --limit 5    # try a few first
npm run import-drive -- --run              # the rest
```

Mux copies each file straight from Drive. Clips keep playing from Drive until their Mux copy is ready. You can stop and rerun it at any time. If Drive reports a daily limit, run it again the next day.

Mux charges for minutes stored and watched, so check [its pricing](https://www.mux.com/pricing) before importing everything. Keep the Drive folder and `static/drive-practices.json`: the site uses that file to group and name these practices.

YouTube clips aren't moved automatically. To move one, upload the original file on the Admin page and delete the YouTube clip.

## Using it as the admin

- **Add a video:** open **Admin** at the bottom of the page, log in, pick the file and fill in the form. Videos with the same date and type become one practice.
- **Edit or delete:** while logged in, open a practice on the main page. The tools are under the player.
- **Categories:** the second bar shows every tag and how many practices have it. Tags come from the practice type, from clip names such as MMA, Wrestling or All Levels, and from the tags you type in. A video with nothing to show beside its date says "Any", which isn't a category.

## Where things are

| Path | What it is |
|---|---|
| `src/routes/` | The main page and the admin page |
| `src/lib/components/` | Navbar, category bar, video card, player |
| `src/lib/practices.ts` | Grouping, tags and search |
| `src/lib/library.svelte.ts` | Loading and saving |
| `src/app.css` | Night and day colors |
| `supabase/` | Database setup and the Mux functions |
| `scripts/import-drive.mjs` | Google Drive import |

## Security

Supabase's row level security decides who can change anything, so hiding buttons isn't what protects the site. The key in `src/lib/config.ts` is meant to be public. The Mux secrets are stored only in Supabase, and in your own `.env`, which git ignores. Anyone with a video's link can watch it.
