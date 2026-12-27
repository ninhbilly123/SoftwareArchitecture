FROM node:20-alpine
WORKDIR /app
COPY api-gateway/package.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY api-gateway/src ./src
EXPOSE 3000
CMD ["npm", "start"]
