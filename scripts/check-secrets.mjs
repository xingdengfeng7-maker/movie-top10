import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parseEnv } from 'node:util';

const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').toString().split('\0').filter(Boolean);
const local = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {};
const values = [local, process.env].flatMap(env => [env.TMDB_API_KEY, env.VITE_TMDB_API_KEY])
  .map(value => value?.trim()).filter(Boolean);
const literal = /(?:\b(?:VITE_)?TMDB_API_KEY|[?&]api_key)\s*=\s*["']?[a-f\d]{32}\b/i;
const blocked = /(?:^|\/)(?:\.env(?:\..*)?|\.vercel\/.*|.*\.local)$/;
const artifact = /TMDB_API_KEY|movie-top10-tmdb-key|x-tmdb-key|[?&]api_key=/i;
function inspect(buffer, built = false) {
  if (values.some(value => buffer.includes(value))) throw new Error('发现配置值，请检查并轮换凭据');
  const text = buffer.toString('utf8');
  if (literal.test(text) || (built && artifact.test(text))) throw new Error('疑似密钥字面量或生产客户端认证代码');
}

try {
  git('check-ignore', '-q', '--no-index', '.env.local');
  if (!/^\s*TMDB_API_KEY=\s*$/m.test(readFileSync('.env.example', 'utf8'))
    || Object.values(parseEnv(readFileSync('.env.example', 'utf8'))).some(Boolean)) {
    throw new Error('环境示例必须留空');
  }
  for (const path of files) {
    if (path !== '.env.example' && blocked.test(path)) throw new Error('发现未忽略的私有文件');
    if (existsSync(path)) inspect(readFileSync(path));
  }
  inspect(git('diff', '--cached', '--binary', '--no-ext-diff'));
  const out = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
  if (!out.some(entry => entry.name.endsWith('.js'))) throw new Error('请先构建');
  for (const file of out) inspect(readFileSync(file.parentPath + '/' + file.name), true);
  console.log('通过工作区、暂存差异和 dist 检查。');
} catch {
  console.error('安全检查失败。请检查忽略规则、密钥、示例文件及生产产物。为保护隐私不打印匹配内容。');
  process.exitCode = 1;
}
