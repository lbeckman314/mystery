# The party server

Watch parties need one small server: a y-websocket server (the protocol
the page's Yjs provider speaks) that relays each party's playback state,
shapes and reactions. `party.mjs` is that, with the limits a public server
needs:

- it serves only room names the page makes (`/mystery-<id>`), and only to
  pages from `ALLOWED_ORIGINS`;
- messages are size- and rate-limited per connection (flooders are
  disconnected), with caps per room and overall;
- it writes nothing to disk and logs no addresses, and a room's state is
  dropped from memory once the room has been empty for `ROOM_TTL_MINUTES`.

| Setting            | Default     | What it does                                        |
| ------------------ | ----------- | --------------------------------------------------- |
| `HOST`             | `127.0.0.1` | Where to listen. `0.0.0.0` in a container.          |
| `PORT`             | `1234`      |                                                     |
| `ALLOWED_ORIGINS`  | (any)       | Comma-separated pages allowed to connect. Set it.   |
| `MAX_PER_ROOM`     | `50`        | Guests per party.                                   |
| `MAX_CONNECTIONS`  | `1000`      | Guests in all.                                      |
| `ROOM_TTL_MINUTES` | `30`        | How long an empty party keeps its film and place.   |

`GET /healthz` answers `ok <n> rooms`.

## Locally

From the repository root, in two terminals:

```sh
npm run party   # the party server on ws://localhost:1234
npm run dev     # the site on http://localhost:5173, pointed at it
```

Open http://localhost:5173, press "Start a watch party", and open the same
link in a second window (a private window gets a different shape).

## On a small server (Docker + Caddy)

Any small Linux VM will do (1 vCPU and 512 MB–1 GB is plenty). Caddy gets
the HTTPS certificate and passes WebSockets through.

1. Point a DNS name at the VM, e.g. an `A` record for `party.example.com`,
   and open ports 22, 80 and 443.
2. On the VM, install Docker and get the code:

   ```sh
   curl -fsSL https://get.docker.com | sudo sh
   git clone https://github.com/lbeckman314/mystery.git
   cd mystery/server
   ```

3. Say where it lives and which site may use it, then start it:

   ```sh
   cat > .env <<'END'
   DOMAIN=party.example.com
   ALLOWED_ORIGINS=https://liambeckman.com
   END
   sudo docker compose up -d --build
   curl https://party.example.com/healthz   # ok 0 rooms
   ```

4. Point the site at it and redeploy (from anywhere with `gh`):

   ```sh
   gh variable set PARTY_URL --body wss://party.example.com -R lbeckman314/mystery
   gh workflow run deploy.yml -R lbeckman314/mystery
   ```

   "Start a watch party" appears on the site once that deploy finishes.

Updating: `git pull && sudo docker compose up -d --build`.
Logs: `sudo docker compose logs -f party` (startup and errors only).

## Without Docker (systemd + Caddy)

```sh
# Node 22 and Caddy (Debian/Ubuntu)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt-get install -y nodejs caddy

# The server, as its own user
sudo useradd --system --home /opt/mystery mystery
sudo git clone https://github.com/lbeckman314/mystery.git /opt/mystery
cd /opt/mystery/server && sudo npm ci --omit=dev
sudo chown -R mystery: /opt/mystery

# Edit ALLOWED_ORIGINS in the unit if needed, then start it
sudo cp mystery-party.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now mystery-party

# HTTPS in front of it
echo 'party.example.com {
	reverse_proxy 127.0.0.1:1234
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Then set `PARTY_URL` and redeploy as in step 4 above.

## Other hosts

The page works with any y-websocket-compatible server, e.g. PartyKit with
`y-partykit` (`PARTY_URL=wss://<project>.<you>.partykit.dev/parties/main`).
This server is just the one that keeps to the shapes-only rules.
