# Who owns the catalogue

The storefront reads the business tables created by `web/db/migrations`. Those records are the catalogue.

| Record | Owns |
| --- | --- |
| `products`, `product_translations` | Product identity, category, sample image path, and English or Tamil text |
| `variants` | Size, selling price in paise, tax rate, and the stock counters |
| `combos`, `combo_translations`, `combo_components` | Fixed combo price, text, and the variants it uses |
| `zones`, `localities` | Where we deliver, the charge, and the free-delivery amount |
| `slots` | The next cut-off shown on the product page |
| `settings` | Shop name, address, phone, WhatsApp number, order hours, FSSAI line |
| `ui_strings` | Tamil screen text, and any English text that should replace the default in `web/src/server/storeText.ts` |

Payload still owns only `users` and `media`. This milestone does not add a Payload product collection. Uploaded photography can move into Payload Media later. The sample pictures in `web/public/catalogue` are stand-ins.

Stock on the storefront is calculated as `on_hand - reserved - committed`. The pages never update those counters. Reservations still go through checkout and `apply_inventory`.

A PIN check lists the served localities for that PIN. Delivery is confirmed only after the customer chooses one of those localities. An active combo with no components is not offered.

Tamil rows are a draft for the owner to review. When a Tamil field is missing, the screen shows the English field. Tanglish is not shown.

"Cleaned" is not built. It is still undecided whether that is a label or a size.

The usual crossed-out price, the cooking video, and "Goes well with" are not on the product page. The design notes said not to show those until the rules are agreed. The cart bar does not show a total or the free-delivery line. Those belong with checkout.
