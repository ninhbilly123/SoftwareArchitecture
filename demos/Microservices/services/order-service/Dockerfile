FROM node:20-alpine
WORKDIR /app
COPY order-service/package.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY order-service/src ./src
COPY order-service/tests ./tests
EXPOSE 3003
CMD ["npm", "start"]
