# Windows office server setup

Run one Creative Work OS API and one PostgreSQL database for the office. The updated Local Demo installer can connect as a desktop client. Browsers use the server's HTTPS address directly.

## Prepare the host

1. Install Node.js 22.13 or newer and PostgreSQL 17. On this branch, run `npm.cmd ci` and `npm.cmd run build`.
2. Create a PostgreSQL role and database for CWOS. Keep PostgreSQL on loopback when it runs on the API host. The application role needs to own its database and apply the repository migrations. Ask the database administrator to provision the `citext` and `pgcrypto` extensions if the role cannot create them.
3. Assign the server a stable private IPv4 address and a DNS name employees can resolve on the LAN. Obtain a certificate and matching private key in PEM format. Include the complete intermediate chain in the certificate file. Each device must trust the issuing CA and the name on the certificate must match the DNS name employees type.
4. Configure the Auth0 application and custom API. Use the actual office URL followed by `/auth/callback` and the exact desktop callback `http://127.0.0.1:47824/auth/callback` in Allowed Callback URLs. Set Allowed Web Origins to the office HTTPS origin where required by your Auth0 configuration. Use exact URLs. Register the HTTPS office origin as the allowed logout return URL if your deployment uses provider logout. Enable the connections and grants your staff use. Native provider sign-in uses PKCE and a fixed loopback listener on each desktop. [Auth0 application settings](https://auth0.com/docs/api/authentication)
5. For email/password registration, configure a working email provider and run the worker so verification codes can reach new employees. The copy-link path covers invitation delivery. It still requires the invited person to verify their identity with a configured method.

## Configure and start

Create `.env.office` in the repository root. Replace every example with your configuration. Restrict access to the file and the TLS private key to the administrators and Windows account that run the service.

```dotenv
NODE_ENV=production
CWOS_LAN_BIND_ADDRESS=192.168.1.100
PORT=8443
WEB_ORIGIN=https://cwos.office.example:8443
CWOS_API_BASE_URL=https://cwos.office.example:8443
CWOS_TLS_CERT_FILE=C:/CWOS/tls/office-chain.pem
CWOS_TLS_KEY_FILE=C:/CWOS/tls/office-key.pem
DATABASE_URL=postgresql://cwos_service:REPLACE@127.0.0.1:5432/cwos
CWOS_AUTH_MODE=auth0
AUTH0_DOMAIN=YOUR_TENANT.auth0.com
AUTH0_AUDIENCE=https://YOUR_API_IDENTIFIER
AUTH0_CLIENT_ID=YOUR_AUTH0_APPLICATION_ID
AUTH0_DB_CONNECTION=Username-Password-Authentication
CWOS_TERMS_VERSION=YOUR_APPROVED_TERMS_VERSION
CWOS_TERMS_URL=https://YOUR_APPROVED_TERMS_HOST/terms
CWOS_PRIVACY_URL=https://YOUR_APPROVED_TERMS_HOST/privacy
CWOS_CONFIG_ENCRYPTION_KEY=
EMAIL_PROVIDER=resend
RESEND_API_KEY=REPLACE
EMAIL_FROM_ADDRESS=noreply@YOUR_VERIFIED_SENDER_DOMAIN
```

URL-encode special characters in the database password. Provision `CWOS_CONFIG_ENCRYPTION_KEY` as 32 cryptographically random bytes encoded in base64. Store the same key for both server processes and back it up securely. Auth0 management or confidential client credentials, if required, belong only in the server environment. The installer takes a server address and never asks employees for these credentials.

Run from the repository root in separate PowerShell windows. Start the worker after the API reports that it is listening.

```powershell
node.exe --env-file=.env.office apps/api/dist/main.js
node.exe --env-file=.env.office apps/worker/dist/main.js
```

The API applies migrations at startup and serves the built web client on the same origin. From an authorised client device, check `https://<your-office-host>:<your-port>/v1/health` for `status: ok` and `dbConnected: true`. Open the same address without `/v1/health` for the web app.

## Restrict LAN access

Use an elevated PowerShell window on the server. Substitute the private interface, port and office CIDR. The application listens on that one address and accepts clients from private IPv4 ranges. The firewall bounds access to your actual office subnet.

```powershell
New-NetFirewallRule -DisplayName "CWOS Office HTTPS" -Direction Inbound -Action Allow `
  -Profile Private -Protocol TCP -LocalAddress 192.168.1.100 -LocalPort 8443 `
  -RemoteAddress 192.168.1.0/24
```

Limit the firewall rule to your managed LAN profile. Keep the PostgreSQL port and the desktop loopback callback off the network. Use no router port forwarding. [Windows Firewall command reference](https://learn.microsoft.com/en-us/powershell/module/netsecurity/new-netfirewallrule?view=windowsserver2025-ps)

## Operate and recover

Press Ctrl+C in both service windows to stop them. Start the API first when restarting. For unattended startup, use a Windows Scheduled Task for each command under a dedicated service account, set the working directory to this checkout, and have the worker start after PostgreSQL and the API are healthy.

Back up PostgreSQL with `pg_dump` and test restoration into a separate database. Back up any configured server chat attachment store and its key according to your security policy. Back up NAS and cloud data using the storage provider's tools. The database backs up CWOS records and metadata. Physical project files remain with the storage provider.

The host must stay running to serve other computers. First-time and renewed Auth0 authentication require access to the provider. A previously verified client can use eligible cached work within its existing offline lease.
