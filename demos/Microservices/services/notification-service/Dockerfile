FROM node:20-alpine
WORKDIR /app
COPY notification-service/package.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY notification-service/src ./src
EXPOSE 3005
CMD ["npm", "start"]
