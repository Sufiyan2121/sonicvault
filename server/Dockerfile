FROM node:22-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    ffmpeg \
    python3 \
    python3-pip \
  && curl -fsSL https://github.com/quickjs-ng/quickjs/releases/latest/download/qjs-linux-x86_64 -o /usr/local/bin/qjs \
  && chmod a+rx /usr/local/bin/qjs \
  && qjs -e "console.log('quickjs ok')" \
  && pip3 install --no-cache-dir --break-system-packages -U "yt-dlp[default]" \
  && printf -- "--js-runtimes quickjs:/usr/local/bin/qjs\n--remote-components ejs:github\n" > /etc/yt-dlp.conf \
  && yt-dlp --version \
  && ffmpeg -version \
  && apt-get purge -y curl \
  && apt-get autoremove -y \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json ./
COPY src ./src

ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

CMD ["node", "--max-old-space-size=128", "src/server.mjs"]
