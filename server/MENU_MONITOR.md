# Menu monitor

The monitor stores proposed menu changes and listing discrepancies separately from the live `Location.hours`, `Location.food`, `Location.drinks`, and `Location.specials` fields. A scan never edits published location data.

The daily scan also checks up to eight businesses without a monitor. It follows clearly labeled happy-hour links from each saved `Location.website`, reads text or visual menus, and enrolls sources only when priced happy-hour items and explicit hours are found. Broken, ambiguous, duplicate, and third-party links are recorded in `MenuSourceDiscovery` and shown in the admin dashboard. Failed discoveries are retried after seven days or when the saved website changes.

## Supported sources

- HTML menus
- Direct or redirected PDFs
- Menu pages containing menu images

PDF files and menu images are sent to the vision-capable model for visual reading. On pages with several PDFs or images, happy-hour assets and the linked page section are preferred.

The fetcher rejects non-HTTP URLs, credentials in URLs, private-network destinations, excessive redirects, unsupported file types, downloads over the configured limit, and slow responses.

## Local configuration

Copy the menu-monitor variables from `.env.example` into `.env`. Do not commit real API or SMTP credentials.

## Add a monitor

Automatic discovery runs during the daily scan. To trigger discovery manually:

```bash
npm run menu:discover -- --limit 100
```

The `/admin` Menu Monitoring page shows coverage and source-discovery reasons. An administrator can add a source override there for a business whose saved website is broken or unclear.

For CLI overrides, use an existing MongoDB location ID:

```bash
npm run menu:add -- LOCATION_ID "https://restaurant.example/menu" "Happy Hour"
```

More than one source URL can be attached to the same location.

## Inspect one URL without writing to MongoDB

Probe discovery and file detection without making an OpenAI request:

```bash
npm run menu:probe -- "https://restaurant.example/menu"
```

Run the full extraction without writing to MongoDB:

```bash
npm run menu:inspect -- "https://restaurant.example/menu"
```

For a compact validation report instead of every extracted item:

```bash
npm run menu:inspect -- "https://restaurant.example/menu" --summary
```

This downloads the source and calls the configured OpenAI model. It prints structured JSON but does not create a snapshot.

## Scan active monitors

```bash
npm run menu:scan
```

To scan only one monitor:

```bash
npm run menu:scan -- --monitor MONITOR_ID
```

The first successful scan creates a baseline and compares it with the published listing immediately. Later scans compare the current source with both the previous source snapshot and the current published listing. Listing audits are saved in `MenuListingAudit`. Only new, source-supported listing differences generate email to `cheers@vansippy.com` when SMTP is configured. Matching scans are silent. Source-to-source proposals remain in `MenuChange` but do not generate email. Daily specials are excluded from listing audits unless a dedicated source comparison is added.

To review the latest listing audit for each monitored venue:

```bash
npm run menu:audits
```

## Scheduling

Hostinger runs `npm run menu:scan` daily. Each run now writes progress and recent venue results to `MenuScanRun`, visible in the admin dashboard. The dashboard can also start a full scan or a single venue check. A database lease prevents scheduled and manual scans from overlapping; a crashed run is marked interrupted when the lease expires and another run begins. The dashboard refreshes every 15 seconds while open.
