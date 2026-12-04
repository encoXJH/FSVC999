import { writeFileSync } from 'node:fs';
import { createEchoTrialState } from '../src/game/echo-trial.js';
import { serializeState } from '../src/game/save.js';

const path = new URL('../assets/game/demo-saves/term-echo.json', import.meta.url);
writeFileSync(path, serializeState(createEchoTrialState()));
console.log('term-echo.json｜惊蛰短试玩快照已更新，原六章未改动');
