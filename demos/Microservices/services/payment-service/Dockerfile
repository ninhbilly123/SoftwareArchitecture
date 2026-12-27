FROM node:20-alpine
WORKDIR /app
COPY payment-service/package.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY payment-service/src ./src
EXPOSE 3004
CMD ["npm", "start"]
