FROM node:20-alpine
WORKDIR /app
COPY product-service/package.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY product-service/src ./src
EXPOSE 3002
CMD ["npm", "start"]
