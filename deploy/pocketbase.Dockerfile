FROM debian:bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl unzip \
  && rm -rf /var/lib/apt/lists/*

COPY pocketbase/VERSION /tmp/pb-version
ARG TARGETARCH
RUN version="$(tr -d '[:space:]' < /tmp/pb-version)" \
  && arch="${TARGETARCH:-$(dpkg --print-architecture)}" \
  && curl -fsSL -o /tmp/pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v${version}/pocketbase_${version}_linux_${arch}.zip" \
  && unzip -o /tmp/pb.zip -d /usr/local/bin \
  && chmod 755 /usr/local/bin/pocketbase \
  && rm /tmp/pb.zip /tmp/pb-version

COPY pocketbase/pb_migrations /pb_migrations
COPY deploy/pocketbase-entrypoint.sh /entrypoint.sh
RUN chmod 755 /entrypoint.sh

EXPOSE 8090
VOLUME /pb_data
ENTRYPOINT ["/entrypoint.sh"]
