import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createAdminClient, listAllUsers } from '../lib/auth.js';
import { loadEnv, MONOREPO_ROOT } from '../lib/env.js';
import { info, success, table, warn } from '../lib/logger.js';
import {
  createDataClient,
  listAllMemberships,
  listBusinesses,
  type BusinessRow,
  type MembershipRow,
} from '../lib/businesses.js';

export interface BackupOptions {
  out: string;
}

const COUNTED_TABLES = [
  'businesses',
  'business_memberships',
  'business_hours',
  'categories',
  'products',
  'presentations',
  'promotions',
  'promotion_items',
  'option_groups',
  'options',
] as const;
type CountedTable = (typeof COUNTED_TABLES)[number];

interface ArtifactInfo {
  bytes: number;
  sha256: string;
}

interface UsersExport {
  exported_at: string;
  users: Array<{
    id: string;
    email: string | null;
    created_at: string;
    last_sign_in_at: string | null;
  }>;
  memberships: Array<{
    user_id: string;
    email: string | null;
    business_id: number;
    business_slug: string;
  }>;
}

interface Manifest {
  created_at: string;
  project_ref: string;
  supabase_cli_version: string;
  files: { 'data.sql': ArtifactInfo; 'users.json': ArtifactInfo };
  row_counts: Record<CountedTable, number>;
}

const IS_WINDOWS = process.platform === 'win32';
const SUPABASE_BIN = IS_WINDOWS ? (process.env.ComSpec ?? 'cmd.exe') : 'supabase';

function supabaseArgs(args: string[]): string[] {
  return IS_WINDOWS ? ['/d', '/s', '/c', 'supabase', ...args] : args;
}

function utcStamp(date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
}

function projectRefFromUrl(url: string): string {
  let ref = '';
  try {
    ref = new URL(url).hostname.split('.')[0] ?? '';
  } catch {
    ref = '';
  }
  if (!ref) {
    throw new Error('No se pudo derivar project_ref de SUPABASE_URL (revisá SUPABASE_URL en .env)');
  }
  return ref;
}

function isPathInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw err;
  }
}

async function artifactInfo(path: string): Promise<ArtifactInfo> {
  const hash = createHash('sha256');
  const { size } = await stat(path);
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk as Buffer);
  }
  return { bytes: size, sha256: hash.digest('hex') };
}

async function readHead(path: string, maxBytes = 65536): Promise<string> {
  const stream = createReadStream(path, { encoding: 'utf8', highWaterMark: maxBytes });
  let text = '';
  try {
    for await (const chunk of stream) {
      text += chunk;
      if (text.length >= maxBytes) {
        text = text.slice(0, maxBytes);
        break;
      }
    }
  } finally {
    stream.destroy();
  }
  return text;
}

async function assertDumpHasRows(
  path: string,
  counts: Record<CountedTable, number>,
): Promise<void> {
  const total = COUNTED_TABLES.reduce((sum, tableName) => sum + counts[tableName], 0);
  if (total === 0) return;
  const head = await readHead(path);
  if (!/\b(?:INSERT INTO|COPY)\s+"?public"?\./.test(head)) {
    throw new Error(
      'data.sql no contiene filas de public aunque la base no está vacía; backup abortado',
    );
  }
}

async function supabaseVersion(): Promise<string> {
  const commandError = new Error(
    "No se pudo ejecutar 'supabase --version'. Verificá que el CLI esté instalado.",
  );
  return new Promise<string>((resolvePromise, rejectPromise) => {
    const child = spawn(SUPABASE_BIN, supabaseArgs(['--version']), {
      cwd: MONOREPO_ROOT,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let stdout = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on('error', () => rejectPromise(commandError));
    child.on('close', (code) => {
      if (code !== 0) {
        rejectPromise(commandError);
        return;
      }
      const lines = stdout.split(/\r?\n/).filter((line) => line.trim() !== '');
      const version = lines.at(-1)?.trim();
      if (!version) {
        rejectPromise(commandError);
        return;
      }
      resolvePromise(version);
    });
  });
}

async function ensureDockerRunning(): Promise<void> {
  const dockerError = new Error('Docker Desktop debe estar corriendo (docker info falló).');
  await new Promise<void>((resolvePromise, rejectPromise) => {
    const child = spawn('docker', ['info'], {
      windowsHide: true,
      stdio: 'ignore',
      timeout: 30_000,
    });
    child.on('error', () => rejectPromise(dockerError));
    child.on('close', (code) => {
      if (code !== 0) rejectPromise(dockerError);
      else resolvePromise();
    });
  });
}

async function dumpData(sqlPath: string, projectRef: string): Promise<void> {
  const child = spawn(
    SUPABASE_BIN,
    supabaseArgs(['db', 'dump', '--linked', '--data-only', '--schema', 'public']),
    {
      cwd: MONOREPO_ROOT,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  if (!child.stdout) {
    child.kill();
    throw new Error('No se pudo leer la salida de supabase db dump.');
  }
  let spawnFailed = false;
  child.on('error', () => {
    spawnFailed = true;
  });
  const closed = new Promise<number | null>((resolvePromise) => {
    child.on('close', (code) => resolvePromise(code));
  });
  try {
    await pipeline(child.stdout, createWriteStream(sqlPath, { flags: 'wx' }));
  } catch (err) {
    child.kill();
    throw err;
  }
  const code = await closed;
  if (spawnFailed || code !== 0) {
    throw new Error(
      `Falló 'supabase db dump' (exit ${code}). Verificá que el proyecto esté linkeado ('supabase link --project-ref ${projectRef}'), que el CLI esté logueado ('supabase login') y que Docker Desktop esté corriendo.`,
    );
  }
}

function buildUsersExport(
  users: User[],
  memberships: MembershipRow[],
  businesses: BusinessRow[],
): UsersExport {
  const emailById = new Map(users.map((user) => [user.id, user.email ?? null]));
  const slugById = new Map(businesses.map((business) => [business.id, business.slug]));
  return {
    exported_at: new Date().toISOString(),
    users: users.map((user) => ({
      id: user.id,
      email: user.email ?? null,
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at ?? null,
    })),
    memberships: memberships.map((membership) => {
      const slug = slugById.get(membership.business_id);
      if (slug === undefined) {
        throw new Error(
          `Membresía con business_id ${membership.business_id} sin negocio (base inconsistente).`,
        );
      }
      return {
        user_id: membership.user_id,
        email: emailById.get(membership.user_id) ?? null,
        business_id: membership.business_id,
        business_slug: slug,
      };
    }),
  };
}

async function countRows(db: SupabaseClient): Promise<Record<CountedTable, number>> {
  const counts = {} as Record<CountedTable, number>;
  for (const tableName of COUNTED_TABLES) {
    const { count, error } = await db
      .from(tableName)
      .select('*', { count: 'exact', head: true });
    if (error) throw new Error(`Error contando ${tableName}: ${error.message}`);
    counts[tableName] = count ?? 0;
  }
  return counts;
}

async function moveDir(from: string, to: string): Promise<void> {
  await rename(from, to);
}

export async function backupCmd(opts: BackupOptions): Promise<void> {
  const { url, secretKey } = loadEnv();
  const projectRef = projectRefFromUrl(url);
  const base = resolve(process.env.INIT_CWD ?? process.cwd(), opts.out);

  if (isPathInside(MONOREPO_ROOT, base)) {
    warn('La carpeta destino está dentro del repo. data.sql y users.json contienen PII: no los commitees.');
  }

  try {
    await mkdir(base, { recursive: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`No se pudo crear la carpeta destino ${base}: ${message}`);
  }

  const stamp = utcStamp();
  const finalDir = join(base, `backup-${stamp}`);
  if (await pathExists(finalDir)) {
    throw new Error(`Ya existe ${finalDir}. Esperá un segundo y volvé a intentar.`);
  }

  let tmpDir: string;
  try {
    tmpDir = await mkdtemp(join(base, '.backup-tmp-'));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`No se pudo escribir en la carpeta destino ${base}: ${message}`);
  }

  try {
    const cliVersion = await supabaseVersion();
    await ensureDockerRunning();

    const sqlPath = join(tmpDir, 'data.sql');
    await dumpData(sqlPath, projectRef);

    const admin = createAdminClient(url, secretKey);
    const db = createDataClient(url, secretKey);
    const [users, memberships, businesses] = await Promise.all([
      listAllUsers(admin),
      listAllMemberships(db),
      listBusinesses(db),
    ]);

    const usersExport = buildUsersExport(users, memberships, businesses);
    const usersJsonPath = join(tmpDir, 'users.json');
    await writeFile(usersJsonPath, JSON.stringify(usersExport, null, 2) + '\n', 'utf8');

    const rowCounts = await countRows(db);
    await assertDumpHasRows(sqlPath, rowCounts);

    const dataInfo = await artifactInfo(sqlPath);
    const usersInfo = await artifactInfo(usersJsonPath);

    const manifest: Manifest = {
      created_at: new Date().toISOString(),
      project_ref: projectRef,
      supabase_cli_version: cliVersion,
      files: { 'data.sql': dataInfo, 'users.json': usersInfo },
      row_counts: rowCounts,
    };
    await writeFile(join(tmpDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    await moveDir(tmpDir, finalDir);

    success(`Backup creado en ${finalDir}`);
    info(`data.sql: ${dataInfo.bytes} bytes · users.json: ${usersInfo.bytes} bytes`);
    info(
      `${usersExport.users.length} usuario(s) Auth · ${usersExport.memberships.length} membresía(s)`,
    );
    table(
      ['tabla', 'filas'],
      COUNTED_TABLES.map((tableName) => [tableName, String(rowCounts[tableName])]),
    );
  } catch (err) {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}
