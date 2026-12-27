const express = require('express');
const { logger, attachObservability } = require('../shared/observability');
const authDomain = require('./domain/authDomain');

const app = express();
app.use(express.json());
attachObservability(app);

const PORT = process.env.PORT || 3001;

app.post('/auth/register', async (req, res) => {
  try {
    const user = await authDomain.register(req.body || {});
    logger.info('User registered', { email: user.email, role: user.role });
    res.status(201).json({ user });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.post('/auth/login', async (req, res) => {
  try {
    const result = await authDomain.login(req.body || {});
    logger.info('User logged in', { email: result.user.email, role: result.user.role });
    res.json(result);
  } catch (err) {
    logger.warn('Login failed', { email: req.body?.email, reason: err.message });
    res.status(err.status || 500).json({ error: err.message });
  }
});

async function start() {
  for (let i = 0; i < 15; i++) {
    try {
      await authDomain.seedDefaultUsers();
      break;
    } catch (err) {
      logger.warn('Waiting for auth_db...', { attempt: i + 1, error: err.message });
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  app.listen(PORT, () => logger.info(`Auth Service listening on port ${PORT}`));
}

start();
