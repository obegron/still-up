# SPOILERS. The data is large and changes seldom, so it has a layer of its own
FROM node:24-alpine
WORKDIR /app
COPY data.bin /app/
COPY site.mjs version /app/
HEALTHCHECK --interval=2s --timeout=10s --retries=5 --start-period=20s CMD wget -qO- http://127.0.0.1/ | grep -q "\"version\":\"$(cat /app/version)\""
CMD ["node", "/app/site.mjs"]
