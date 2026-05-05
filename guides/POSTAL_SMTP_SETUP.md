# Postal SMTP Setup for MatBoss

> **Known deliverability gotcha — read first.**
> The Postal VPS lives on DigitalOcean, which blocks outbound port 25 by default. Postal will accept the SMTP submission from Netlify (return `250 OK`, log a `messageId`, and the UI will say "Verification code sent") but the queued message will never reach Gmail, Yahoo, etc., because Postal cannot open a TCP connection to the recipient MX on port 25.
>
> Two ways to resolve:
>
> 1. **Open a DigitalOcean ticket** at `cloud.digitalocean.com/support/tickets/new` asking for outbound port 25 to be unblocked on the droplet hosting `postal.matboss.online`. After they approve, Postal SMTP works end-to-end with no code change.
> 2. **Set `RESEND_API_KEY`** in Netlify environment variables (and locally in `.env`). When that key is present, `netlify/functions/account.ts` sends OTPs via Resend's HTTPS API instead of Postal SMTP, bypassing port 25 entirely. Free tier covers 3,000 messages/month, which is plenty for OTP volume. The `From` address must be on a domain you've verified in Resend — `matboss.online` already has aligned SPF/DKIM via the records below, so adding it as a Resend domain is a few clicks.
>
> The two paths can coexist; if both are configured, Resend wins and Postal is the fallback.

This project sends OTP verification emails through SMTP when these Netlify environment variables are present:

```text
SMTP_HOST=postal.matboss.online
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_REQUIRE_TLS=false
SMTP_AUTH_METHOD=PLAIN
SMTP_USER=x
SMTP_PASS=<postal-smtp-credential-value>
SMTP_FROM=MatBoss <info@matboss.online>
```

Postal accepts any username for `PLAIN` or `LOGIN` SMTP auth. Use `x` for `SMTP_USER`; the actual secret is the SMTP credential value generated inside the Postal web interface for the MatBoss mail server.

Current production VPS:

```text
POSTAL_VPS_PUBLIC_IPV4=165.22.139.228
SMTP_HOST=postal.matboss.online
```

`SMTP_PORT=2525` is intentional for the app because hosted serverless providers can have unreliable outbound access to port 25. The VPS keeps port 25 open for normal SMTP/MX traffic, and also runs `postal-smtp-submission.service` on `0.0.0.0:2525` for authenticated application sending.

`SMTP_REQUIRE_TLS=false` is intentional for the current VPS because Postal SMTP is listening without a configured SMTP TLS certificate. Change it to `true` only after STARTTLS is configured and verified on the Postal SMTP submission service.

## Postal Hostnames

The current Postal app lives at `/root/postal`. Use these values in `/root/postal/config/postal/postal.yml`:

```yaml
version: 2

postal:
  web_hostname: postal.matboss.online
  smtp_hostname: postal.matboss.online

dns:
  mx_records:
    - mx1.postal.matboss.online
    - mx2.postal.matboss.online
  spf_include: spf.postal.matboss.online
  return_path_domain: rp.postal.matboss.online
  route_domain: routes.postal.matboss.online
  track_domain: track.postal.matboss.online
```

## DNS Records

The current Postal VPS public IPv4 is `165.22.139.228`. Add the IPv6 records only if the VPS has stable IPv6 and Postal is listening on it.

| Host/name | Type | Value |
| --- | --- | --- |
| `postal.matboss.online` | A | `165.22.139.228` |
| `postal.matboss.online` | AAAA | `<POSTAL_IPV6>` |
| `mx1.postal.matboss.online` | A | `165.22.139.228` |
| `mx1.postal.matboss.online` | AAAA | `<POSTAL_IPV6>` |
| `mx2.postal.matboss.online` | A | `165.22.139.228` |
| `mx2.postal.matboss.online` | AAAA | `<POSTAL_IPV6>` |
| `spf.postal.matboss.online` | TXT | `v=spf1 ip4:165.22.139.228 ~all` |
| `rp.postal.matboss.online` | A | `165.22.139.228` |
| `rp.postal.matboss.online` | AAAA | `<POSTAL_IPV6>` |
| `rp.postal.matboss.online` | MX | `10 postal.matboss.online` |
| `rp.postal.matboss.online` | TXT | `v=spf1 a mx include:spf.postal.matboss.online ~all` |
| `postal._domainkey.rp.postal.matboss.online` | TXT | value from `postal default-dkim-record` |
| `routes.postal.matboss.online` | MX | `10 postal.matboss.online` |
| `track.postal.matboss.online` | A | `165.22.139.228` |
| `track.postal.matboss.online` | AAAA | `<POSTAL_IPV6>` |
| `matboss.online` | TXT | merge into the existing SPF record: `include:spf.postal.matboss.online` |
| `postal-mLjgVJ._domainkey.matboss.online` | TXT | DKIM value shown by Postal for the current `matboss.online` sending domain |
| `_dmarc.matboss.online` | TXT | `v=DMARC1; p=none; rua=mailto:dmarc@matboss.online; adkim=s; aspf=s` |

Use only one SPF TXT record at `matboss.online`. If the domain already has SPF, merge `include:spf.postal.matboss.online` into that existing record instead of adding a second SPF record.

If the VPS has IPv6, append `ip6:<POSTAL_IPV6>` to the `spf.postal.matboss.online` TXT value.

Do not replace the root `matboss.online` MX records unless inbound mailbox hosting for addresses like `info@matboss.online` is intentionally moving to Postal. Outbound authenticated sending does not require changing root MX.

## Server-Side Requirements

- Dedicated VPS, at least 4 GB RAM, 2 CPU cores, and 25 GB disk.
- Ruby/Bundler Postal app installed at `/root/postal`.
- MySQL running locally.
- Outbound port 25 unblocked by the VPS provider.
- Inbound firewall rules for 25, 80, 443, and any submission port you expose for the app.
- PTR/reverse DNS at the VPS provider: `165.22.139.228` should resolve back to `postal.matboss.online`.
- `postal-smtp.service` and `postal-worker.service` enabled and active in `systemd`.

Current service commands:

```bash
systemctl status postal-smtp postal-smtp-submission postal-worker
systemctl restart postal-smtp postal-smtp-submission postal-worker
ss -ltnp | grep -E ':(25|2525)'
```

Expected listener:

```text
0.0.0.0:25
0.0.0.0:2525
```

## Postal Credential

The application does not need a real mailbox password. It needs an SMTP credential generated inside Postal for the MatBoss mail server.

Current Postal records on the VPS:

```text
Organization: matboss
Server: matboss
Sending domain: matboss.online, verified
Credential name: MatBoss app SMTP
SMTP_USER: x
SMTP_PASS: stored in local .env and should be mirrored into Netlify
```

If the credential ever needs to be recreated:

1. Create an organization and a mail server in the Postal UI.
2. Add `matboss.online` as a sending domain.
3. Complete or manually verify the DNS checks for SPF, DKIM, return path, and domain verification.
4. Open the MatBoss mail server, go to **Credentials**, and create a new SMTP credential.
5. Name it `MatBoss app SMTP` or similar.
6. Copy the generated credential value immediately. Treat it like a password.
7. Put that credential value in `.env` for local testing and in Netlify as `SMTP_PASS`.

For `PLAIN` or `LOGIN` SMTP authentication, Netlify should use:

```text
SMTP_USER=x
SMTP_PASS=<the SMTP credential string generated by Postal>
```

Set the full production environment in Netlify:

```text
SMTP_HOST=postal.matboss.online
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_REQUIRE_TLS=false
SMTP_AUTH_METHOD=PLAIN
SMTP_USER=x
SMTP_PASS=<the SMTP credential string generated by Postal>
SMTP_FROM=MatBoss <info@matboss.online>
```

To test the credential locally before deploying, temporarily add those same SMTP values to `.env`, then run:

```powershell
npm run smtp:test -- info@matboss.online
```

Expected success:

```text
SMTP verified and test email queued: <...@matboss.online>
```

Do not commit `.env`. The production value should live in Netlify environment variables.
