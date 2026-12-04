import { Hono } from 'hono';
import { serve } from '@hono/node-server';

import { createServer, getServerPort } from '@devvit/web/server';
import { menu } from './routes/menu';
import { triggers } from './routes/triggers';
import { scheduler } from './routes/scheduler';
import { card } from './routes/card';
import { daily } from './routes/daily';
import { prefs } from './routes/prefs';
import { stages } from './routes/stages';
import { postTodaysDaily } from './core/dailyPost';

const app = new Hono();

const api = new Hono();
// In case the scheduler did not run: a player's visit makes today's post if there is none yet (never a second one).
api.use('*', async (_c, next) => {
  await postTodaysDaily().catch((error) => console.error('daily post on visit failed:', String(error)));
  await next();
});
api.route('/card', card);
api.route('/daily', daily);
api.route('/prefs', prefs);
api.route('/stages', stages);

const internal = new Hono();
internal.route('/menu', menu);
internal.route('/triggers', triggers);
internal.route('/scheduler', scheduler);

app.route('/api', api);
app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer: createServer,
  port: getServerPort(),
});
