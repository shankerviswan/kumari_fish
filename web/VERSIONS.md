# Versions chosen for Milestone 1

Verified against the published npm registry on 7 Dec 2026, before scaffolding.

| Package | Installed | Published requirement |
| --- | --- | --- |
| Node.js | 24.23.0 | `payload@3.94.2` engines: `^22.23.5 \|\| ^24.22.3 \|\| >=26.13.1` |
| payload, @payloadcms/next, @payloadcms/db-postgres, @payloadcms/ui, @payloadcms/richtext-lexical | 3.94.2 | Current stable `payload` release. `create-payload-app@3.94.2` is the same version. |
| next | 16.4.6 | `@payloadcms/next@3.94.2` accepts `>=16.4.5 <17.0.0`. The official blank template pins 16.4.6. |
| react, react-dom | 19.2.9 | `@payloadcms/ui@3.94.2` accepts `~19.2.9` or `^19.3.1`. The official blank template pins 19.2.9. Next.js 16.4.6 accepts React 19. |
| typescript | 5.7.3 | Pinned by the official Payload 3.94.2 blank template. |

The Payload documentation on the `main` branch describes a later major line that requires TypeScript 6.0.3 and React 19.3.1. Those requirements are not what `payload@3.94.2` publishes. This app follows the published 3.94.2 peers and the blank template pins.

PostgreSQL 16 is the local server. Application money columns are `bigint` paise.

Payload migrations own Payload tables (`web/src/migrations`, `push: false`). Application SQL migrations own the transactional tables (`web/db/migrations`). Both use the same cluster and a different database name: `kumari` for development, `kumari_test` for tests. `kumari_poc` is the disposable PoC database and is not migrated by this app.
