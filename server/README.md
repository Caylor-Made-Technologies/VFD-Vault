# License server

Three Supabase Edge Functions in the project **vfd-vault-licenses** and the database in `schema.sql`.
GitHub doesn't deploy these: after changing one, deploy it to Supabase too (with `_shared/lib.ts`).

| Function | Who calls it | JWT check |
| --- | --- | --- |
| `license` | the app: unlock, quiet check, claim after buying, daily ping | off (public) |
| `polar-webhook` | Polar, signed | off (checks Polar's signature) |
| `license-admin` | the owner page | off (checks the sign-in and the admins table itself) |

Secrets (Supabase › Edge Functions › Secrets): `POLAR_WEBHOOK_SECRET` and `POLAR_PRODUCT_ID`.
Without both, sales are not turned into keys and Polar keeps retrying.

The free database pauses after about a week unused; `.github/workflows/keep-license-server-awake.yml`
pings it daily. GitHub turns scheduled workflows off after 60 days with no repo activity, and emails
before it does: turn it back on from the Actions tab if that happens.
