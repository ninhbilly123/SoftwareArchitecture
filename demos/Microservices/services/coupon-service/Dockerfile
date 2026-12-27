FROM node:20-alpine
WORKDIR /app
COPY coupon-service/package.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY coupon-service/src ./src
COPY coupon-service/tests ./tests
EXPOSE 3006
CMD ["npm", "start"]
