# Menu monitor

The monitor stores proposed menu changes and listing discrepancies separately from the live `Location.hours`, `Location.food`, `Location.drinks`, and `Location.specials` fields. A scan never edits published location data.

## Supported sources

- HTML menus
- Direct or redirected PDFs
- Menu pages containing menu images

The fetcher rejects non-HTTP URLs, credentials in URLs, private-network destinations, excessive redirects, unsupported file types, downloads over the configured limit, and slow responses.

## Local configuration

Copy the menu-monitor variables from `.env.example` into `.env`. Do not commit real API or SMTP credentials.

## Add a monitor

Use an existing MongoDB location ID:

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

The first successful scan creates a baseline and compares it with the published listing immediately. Later scans compare the current source with both the previous source snapshot and the current published listing. Listing audits are saved in `MenuListingAudit`, and new discrepancies generate an email when SMTP is configured. Existing source-change proposals remain in `MenuChange`.

To review the latest listing audit for each monitored venue:

```bash
npm run menu:audits
```

## Scheduling

Run `npm run menu:scan` once daily. Prevent overlapping runs at the scheduler level until a database-backed job lock is added.
