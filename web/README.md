# Kumari Fish Market

This directory is the production app. Milestone 1 is the transactional schema, the order transition service, and the tests around them. Storefront and owner screens are later milestones.

Local PostgreSQL, migrations, and tests are in [LOCAL.md](LOCAL.md). The package versions and why they were chosen are in [VERSIONS.md](VERSIONS.md).

The blank Payload admin is still the template shell. Orders are not Payload collections. Direct writes to `/api/orders/:id` are rejected. Status changes go through `/api/orders/transitions`.
