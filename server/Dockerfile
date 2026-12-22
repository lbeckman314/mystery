# The mystery party server. Build from this folder:
#   docker build -t mystery-party .
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY party.mjs ./
ENV HOST=0.0.0.0 PORT=1234 NODE_ENV=production
EXPOSE 1234
USER node
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||1234)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "party.mjs"]
