FROM node:22-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src ./src
COPY scripts ./scripts
RUN mkdir -p public/geojson private/evidence private/ai-diffs

EXPOSE 5000
CMD ["npm", "run", "start"]
