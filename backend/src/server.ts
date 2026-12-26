import http from 'http';
import { createApp } from './app';
import { env, isDevAuthAllowed } from './config/env';
import { startOfferExpiryJob } from './jobs/offerExpiryJob';
import { initSocket } from './realtime/socket';

const app = createApp();
const server = http.createServer(app);

initSocket(server);
startOfferExpiryJob(15_000);

server.listen(env.PORT, () => {
  console.log(`GymQueue SE API listening on http://localhost:${env.PORT}`);
  console.log(`Auth mode: ${isDevAuthAllowed() ? 'DEV (demo login enabled)' : 'GOOGLE OAUTH'}`);
});

