import { execFileSync } from 'node:child_process';

const rawPort = process.argv[2];
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Cách dùng: npm run port:kill -- <port>');
  console.error('Ví dụ: npm run port:kill -- 5173');
  process.exit(1);
}

function windowsListeningPids() {
  const output = execFileSync(
    'netstat',
    ['-ano', '-p', 'tcp'],
    { encoding: 'utf8' }
  );
  return output
    .split(/\r?\n/)
    .map(line => line.trim().split(/\s+/))
    .filter(columns =>
      columns[0] === 'TCP'
      && columns[1]?.endsWith(`:${port}`)
      && columns[3] === 'LISTENING'
    )
    .map(columns => Number(columns[4]))
    .filter(Number.isInteger);
}

function unixListeningPids() {
  try {
    const output = execFileSync(
      'lsof',
      ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'],
      { encoding: 'utf8' }
    );
    return output.split(/\s+/).map(Number).filter(Number.isInteger);
  } catch (lsofError) {
    if (lsofError?.status !== 1) {
      try {
        const output = execFileSync('ss', ['-ltnp', `sport = :${port}`], { encoding: 'utf8' });
        return [...output.matchAll(/pid=(\d+)/g)].map(match => Number(match[1]));
      } catch (ssError) {
        console.error(`Không đọc được process đang giữ port ${port}: ${lsofError.message}`);
        console.error(ssError.message);
        process.exit(1);
      }
    }
    return [];
  }
}

const pids = [...new Set(
  process.platform === 'win32' ? windowsListeningPids() : unixListeningPids()
)].filter(pid => pid > 0 && pid !== process.pid);

if (pids.length === 0) {
  console.log(`Không có process nào đang listen port ${port}.`);
  process.exit(0);
}

let failed = false;
for (const pid of pids) {
  try {
    process.kill(pid);
    console.log(`Đã dừng PID ${pid} đang listen port ${port}.`);
  } catch (error) {
    failed = true;
    console.error(`Không thể dừng PID ${pid}: ${error.message}`);
  }
}

if (failed) process.exit(1);
