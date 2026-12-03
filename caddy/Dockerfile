# Caddy with two extra modules:
# - caddy-dns/cloudflare: gets certificates through Cloudflare DNS (DNS-01),
#   which works while Cloudflare proxies the romori.dev hosts.
# - caddy-cloudflare-ip: keeps Cloudflare's IP ranges up to date, so Caddy
#   can trust the visitor IP that Cloudflare sends.
FROM caddy:2-builder AS builder

RUN xcaddy build \
    --with github.com/caddy-dns/cloudflare \
    --with github.com/WeidiDeng/caddy-cloudflare-ip

FROM caddy:2

COPY --from=builder /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
