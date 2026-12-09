// Applies database migrations from inside the API image:
//   docker compose run --rm api node scripts/migrate.cjs
// Uses DATABASE_URL. Migrations ship in @tacticians-arena/db.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const dbDir = path.dirname(require.resolve('@tacticians-arena/db/package.json'));
const prisma = require.resolve('prisma/build/index.js', { paths: [dbDir] });
execFileSync(process.execPath, [prisma, 'migrate', 'deploy'], { cwd: dbDir, stdio: 'inherit' });
