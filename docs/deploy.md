# Deploy on Oracle Cloud

The production stack is three containers: Nuxt, PocketBase, and Caddy. Caddy gets a Let's Encrypt certificate and publishes only the site. PocketBase stays on the private network. The browser reaches it at `https://<domain>/pb/api`, which is the path the file page already uses. Accounts, chats and uploads live in the `pb_data` volume and survive a reboot.

Scheduled posts and outreach mail run while the `app` container is up.

## What you need

- An Oracle Cloud account with an Always Free Ampere instance: shape `VM.Standard.A1.Flex`, 2 OCPUs, 4 GB memory, Ubuntu 24.04. Use 4 GB rather than the full free allowance so the machine does not look idle.
- A hostname with an A record pointing at the VM's public IP, created before the first start. Let's Encrypt refuses a certificate until that record is visible.
- Ports 80 and 443 open in the subnet security list, from `0.0.0.0/0`. Port 22 only from your own IP.

## First boot

SSH in as the default user and install Docker. The script also adds 2 GB of swap (the image build needs it on a 4 GB machine) and opens ports 80 and 443 in the VM firewall. The security list in the Oracle console is a separate step.

```bash
sudo apt-get update
sudo apt-get install -y git
git clone <your-repo-url> motivait
cd motivait
sudo sh deploy/oracle-prepare.sh
```

Log out and SSH back in, so your user can run Docker without `sudo`.

Copy the production env file and replace every secret. `openssl rand -base64 32` is a good `ENCRYPTION_KEY`. `POCKETBASE_ADMIN_EMAIL` and `POCKETBASE_ADMIN_PASSWORD` are the database superuser, not an account you use in the app. The PocketBase admin site is not on the public internet.

```bash
cp deploy/env.example .env
```

Set `APP_DOMAIN` to the hostname only (`motivait.example.com`) and `ACME_EMAIL` to a real mailbox. `APP_URL` must be `https://` plus that same hostname.

```bash
docker compose up -d --build
```

The first build takes several minutes. Then open `https://<APP_DOMAIN>` and create the first account. That account is the app admin.

## Updates

```bash
git pull
docker compose up -d --build
```

`docker compose down` stops the site and keeps the database. `docker compose down -v` deletes it.

## Backup

The volume name is `motivait_pb_data`.

```bash
docker run --rm -v motivait_pb_data:/data -v "$PWD":/backup alpine \
  tar -C /data -czf /backup/pb-data.tgz .
```

Copy `pb-data.tgz` off the VM. Restoring is the same tar in the other direction, with the stack stopped.

## When the site does not come up

- Certificate errors: the A record does not point at this VM yet, or port 80 is closed. Caddy needs port 80 for the challenge. Check with `docker compose logs caddy`.
- The app restarts: PocketBase is down, or `ENCRYPTION_KEY` is shorter than 16 characters. Check with `docker compose logs app`.
- The page loads only from the VM itself: the Oracle security list is still missing 80 and 443. The prepare script cannot change that.
