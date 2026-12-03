import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { loadEnv } from 'vite';

const { Client } = pg;
const profiles = {
  prod: 'vivu_prod',
  dev: 'vivu_dev'
};

const quoteIdentifier = value => `"${String(value).replaceAll('"', '""')}"`;
const quoteTable = (schema, table) =>
  `${quoteIdentifier(schema)}.${quoteIdentifier(table)}`;
const normalizeUuid = value => String(value).trim().toLowerCase();

export function parsePgArray(value) {
  if (Array.isArray(value)) return value.map(String);
  if (value === null || value === undefined) return [];
  const text = String(value).trim();
  if (text === '{}') return [];
  if (!(text.startsWith('{') && text.endsWith('}'))) return [text];

  const values = [];
  let item = '';
  let quoted = false;
  let escaped = false;
  for (const char of text.slice(1, -1)) {
    if (escaped) {
      item += char;
      escaped = false;
    } else if (char === '\\' && quoted) {
      escaped = true;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      values.push(item);
      item = '';
    } else {
      item += char;
    }
  }
  values.push(item);
  return values;
}

export function validateTransferTargets(source, target) {
  const sameProject =
    source.url.replace(/\/$/, '') === target.url.replace(/\/$/, '');
  const sameDatabase = source.databaseUrl === target.databaseUrl;
  if (source.schema === target.schema && (sameProject || sameDatabase)) {
    throw new Error(
      'Nguồn và đích không được trỏ cùng schema trên cùng Supabase project/database.'
    );
  }
}

export function sortTablesByForeignKeys(tables, foreignKeys, schema) {
  const tableSet = new Set(tables);
  const dependencies = new Map(tables.map(table => [table, new Set()]));

  for (const key of foreignKeys) {
    if (
      key.schema === schema
      && key.referencedSchema === schema
      && key.table !== key.referencedTable
      && tableSet.has(key.referencedTable)
    ) {
      dependencies.get(key.table).add(key.referencedTable);
    }
  }

  const result = [];
  const remaining = new Set(tables);
  while (remaining.size > 0) {
    const ready = [...remaining]
      .filter(table => [...dependencies.get(table)].every(item => !remaining.has(item)))
      .sort();
    if (ready.length === 0) {
      throw new Error(
        'Schema có vòng phụ thuộc khóa ngoại không thể copy theo thứ tự an toàn.'
      );
    }
    for (const table of ready) {
      result.push(table);
      remaining.delete(table);
    }
  }

  return result;
}

export function remapUserReferences(row, userColumns, userMap) {
  const copy = { ...row };
  for (const column of userColumns) {
    const value = copy[column];
    if (value === null || value === undefined) continue;
    const mapped = userMap.get(normalizeUuid(value));
    if (!mapped) {
      throw new Error(
        `Thiếu ánh xạ tài khoản dev cho cột ${column}; đã hủy copy để tránh khóa ngoại lỗi.`
      );
    }
    copy[column] = mapped;
  }
  return copy;
}

export function findUserReferenceColumns(metadata, schema) {
  const result = new Map(metadata.tables.map(table => [table, new Set()]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of metadata.foreignKeys) {
      if (key.columns.length !== 1 || key.referencedColumns.length !== 1) continue;
      const directlyReferencesUser =
        key.referencedSchema === 'auth' && key.referencedTable === 'users';
      const referencesUserBackedColumn =
        key.referencedSchema === schema
        && result.get(key.referencedTable)?.has(key.referencedColumns[0]);
      if (!directlyReferencesUser && !referencesUserBackedColumn) continue;

      const columns = result.get(key.table);
      if (!columns.has(key.columns[0])) {
        columns.add(key.columns[0]);
        changed = true;
      }
    }
  }
  return result;
}

function placeholderEmail(sourceId) {
  return `vivu-copy-${normalizeUuid(sourceId)}@vivu.invalid`;
}

function readProfile(profile) {
  const fileEnv = loadEnv(profile, process.cwd(), '');
  const upper = profile.toUpperCase();
  const declaredProfile = fileEnv.VITE_SUPABASE_PROFILE?.trim();
  const schema = fileEnv.VITE_SUPABASE_SCHEMA?.trim() || profiles[profile];
  const url = fileEnv.VITE_SUPABASE_URL?.trim();
  const databaseUrl = (
    process.env[`SUPABASE_${upper}_DB_URL`]
    || fileEnv[`SUPABASE_${upper}_DB_URL`]
    || fileEnv.SUPABASE_DB_URL
    || ''
  ).trim();
  const secretKey = (
    process.env[`SUPABASE_${upper}_SECRET_KEY`]
    || fileEnv[`SUPABASE_${upper}_SECRET_KEY`]
    || (profile === 'dev' ? process.env.SUPABASE_SECRET_KEY : '')
    || fileEnv.SUPABASE_SECRET_KEY
    || ''
  ).trim();

  if (!profiles[profile]) {
    throw new Error(`Profile không hỗ trợ: ${profile}.`);
  }
  if (declaredProfile !== profile) {
    throw new Error(
      `VITE_SUPABASE_PROFILE trong .env.${profile} phải là ${profile}.`
    );
  }
  if (schema !== profiles[profile]) {
    throw new Error(
      `VITE_SUPABASE_SCHEMA trong .env.${profile} phải là ${profiles[profile]}.`
    );
  }
  try {
    const parsedUrl = new URL(url);
    if (!parsedUrl.protocol.startsWith('http')) throw new Error();
  } catch {
    throw new Error(`Thiếu VITE_SUPABASE_URL hợp lệ trong .env.${profile}.`);
  }
  if (!databaseUrl) {
    throw new Error(
      `Thiếu SUPABASE_${upper}_DB_URL hoặc SUPABASE_DB_URL trong terminal, `
      + `.env.${profile}, .env.${profile}.local, .env hoặc .env.local.`
    );
  }
  try {
    const parsedDbUrl = new URL(databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(parsedDbUrl.protocol)) {
      throw new Error();
    }
  } catch {
    throw new Error(`SUPABASE_DB_URL cho profile ${profile} không phải PostgreSQL URL.`);
  }

  return { profile, schema, url, databaseUrl, secretKey };
}

export function pgOptions(databaseUrl) {
  const parsed = new URL(databaseUrl);
  const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
  const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
  if (localHosts.has(parsed.hostname) || sslMode === 'disable') {
    return {
      connectionString: databaseUrl,
      connectionTimeoutMillis: 15_000,
      ssl: false
    };
  }
  if (
    ['verify-ca', 'verify-full'].includes(sslMode)
    || parsed.searchParams.has('sslrootcert')
  ) {
    return {
      connectionString: databaseUrl,
      connectionTimeoutMillis: 15_000
    };
  }
  return {
    connectionString: databaseUrl,
    connectionTimeoutMillis: 15_000,
    ssl: { rejectUnauthorized: false }
  };
}
export function buildConflictClause(writableColumns, primaryKeys, updateExisting) {
  const quoteColumns = columns => columns.map(quoteIdentifier);
  if (!updateExisting || primaryKeys.length === 0) {
    return {
      clause: 'on conflict do nothing',
      returningInserted: false
    };
  }

  const keySet = new Set(primaryKeys);
  const updateColumns = writableColumns.filter(column => !keySet.has(column));
  if (updateColumns.length === 0) {
    return {
      clause: `on conflict (${quoteColumns(primaryKeys).join(', ')}) do nothing`,
      returningInserted: false
    };
  }

  const assignments = updateColumns
    .map(column => `${quoteIdentifier(column)} = excluded.${quoteIdentifier(column)}`)
    .join(', ');
  const comparison = updateColumns
    .map(column =>
      `target.${quoteIdentifier(column)} is distinct from excluded.${quoteIdentifier(column)}`
    )
    .join(' or ');
  return {
    clause:
      `on conflict (${quoteColumns(primaryKeys).join(', ')}) do update\n`
      + `       set ${assignments}\n`
      + `       where ${comparison}`,
    returningInserted: true,
    targetAlias: 'target'
  };
}

async function readMetadata(client, schema) {
  const tablesResult = await client.query(
    `select table_name
     from information_schema.tables
     where table_schema = $1 and table_type = 'BASE TABLE'
     order by table_name`,
    [schema]
  );
  const columnsResult = await client.query(
    `select table_name, column_name, ordinal_position, is_generated, is_identity
     from information_schema.columns
     where table_schema = $1
     order by table_name, ordinal_position`,
    [schema]
  );
  const primaryKeysResult = await client.query(
    `select child.relname as table_name,
            array_agg(attribute.attname order by key_position.ordinality) as columns
     from pg_constraint as con
     join pg_class as child on child.oid = con.conrelid
     join pg_namespace as child_schema on child_schema.oid = child.relnamespace
     cross join lateral unnest(con.conkey)
       with ordinality as key_position(attnum, ordinality)
     join pg_attribute as attribute
       on attribute.attrelid = con.conrelid
      and attribute.attnum = key_position.attnum
     where con.contype = 'p'
       and child_schema.nspname = $1
     group by child.relname`,
    [schema]
  );
  const foreignKeysResult = await client.query(
    `select child_schema.nspname as schema,
            child.relname as table_name,
            parent_schema.nspname as referenced_schema,
            parent.relname as referenced_table,
            array_agg(child_attribute.attname
                      order by key_position.ordinality) as columns,
            array_agg(parent_attribute.attname
                      order by key_position.ordinality) as referenced_columns,
            con.conname as constraint_name
     from pg_constraint as con
     join pg_class as child on child.oid = con.conrelid
     join pg_namespace as child_schema on child_schema.oid = child.relnamespace
     join pg_class as parent on parent.oid = con.confrelid
     join pg_namespace as parent_schema on parent_schema.oid = parent.relnamespace
     cross join lateral unnest(con.conkey, con.confkey)
       with ordinality as key_position(child_attnum, parent_attnum, ordinality)
     join pg_attribute as child_attribute
       on child_attribute.attrelid = con.conrelid
      and child_attribute.attnum = key_position.child_attnum
     join pg_attribute as parent_attribute
       on parent_attribute.attrelid = con.confrelid
      and parent_attribute.attnum = key_position.parent_attnum
     where con.contype = 'f'
       and child_schema.nspname = $1
     group by child_schema.nspname, child.relname,
              parent_schema.nspname, parent.relname, con.conname`,
    [schema]
  );

  const columns = new Map();
  for (const row of columnsResult.rows) {
    if (!columns.has(row.table_name)) columns.set(row.table_name, []);
    columns.get(row.table_name).push({
      name: row.column_name,
      writable: row.is_generated === 'NEVER',
      identity: row.is_identity === 'YES'
    });
  }

  const primaryKeys = new Map(
    primaryKeysResult.rows.map(row => [
      row.table_name,
      parsePgArray(row.columns)
    ])
  );
  const foreignKeys = foreignKeysResult.rows.map(row => ({
    schema: row.schema,
    table: row.table_name,
    referencedSchema: row.referenced_schema,
    referencedTable: row.referenced_table,
    columns: parsePgArray(row.columns),
    referencedColumns: parsePgArray(row.referenced_columns),
    name: row.constraint_name
  }));

  return {
    tables: tablesResult.rows.map(row => row.table_name),
    columns,
    primaryKeys,
    foreignKeys
  };
}

function verifyCompatibleMetadata(source, target, sourceSchema, targetSchema) {
  const sourceTables = new Set(source.tables);
  const targetTables = new Set(target.tables);
  const missingTables = [...sourceTables].filter(table => !targetTables.has(table));
  if (missingTables.length > 0) {
    throw new Error(
      `Dev chưa có các bảng sau, hãy chạy migration trước: ${missingTables.join(', ')}.`
    );
  }

  for (const table of source.tables) {
    const sourceColumns = source.columns.get(table).filter(column => column.writable);
    const targetColumns = new Set(
      target.columns.get(table).filter(column => column.writable).map(column => column.name)
    );
    const missingColumns = sourceColumns
      .map(column => column.name)
      .filter(column => !targetColumns.has(column));
    if (missingColumns.length > 0) {
      throw new Error(
        `Bảng ${targetSchema}.${table} thiếu cột: ${missingColumns.join(', ')}.`
      );
    }
  }

  for (const key of target.foreignKeys) {
    if (key.referencedSchema === sourceSchema) {
      throw new Error(
        `Khóa ngoại ${key.name} của ${targetSchema}.${key.table} vẫn trỏ sang ${sourceSchema}.`
      );
    }
  }
}

async function collectReferencedUsers(client, metadata, schema) {
  const result = new Set();
  for (const key of metadata.foreignKeys) {
    if (key.referencedSchema !== 'auth' || key.referencedTable !== 'users') {
      continue;
    }
    if (key.columns.length !== 1 || key.referencedColumns.length !== 1) {
      throw new Error(`Khóa ngoại auth.users tổng hợp chưa được script hỗ trợ: ${key.name}.`);
    }
    const column = quoteIdentifier(key.columns[0]);
    const rows = await client.query(
      `select distinct ${column}::text as id
       from ${quoteTable(schema, key.table)}
       where ${column} is not null`
    );
    for (const row of rows.rows) result.add(normalizeUuid(row.id));
  }
  return [...result].sort();
}

async function buildUserMap({
  sourceClient,
  targetClient,
  source,
  target,
  referencedUserIds,
  dryRun
}) {
  if (referencedUserIds.length === 0) {
    return { userMap: new Map(), plannedUsers: 0, createdUsers: 0 };
  }

  const sourceUsersResult = await sourceClient.query(
    `select id::text, email from auth.users where id = any($1::uuid[])`,
    [referencedUserIds]
  );
  const sourceUsers = new Map(
    sourceUsersResult.rows.map(row => [normalizeUuid(row.id), row.email || ''])
  );
  const missingSourceUsers = referencedUserIds.filter(id => !sourceUsers.has(id));
  if (missingSourceUsers.length > 0) {
    throw new Error(
      `Tìm thấy khóa ngoại tới ${missingSourceUsers.length} auth.users không tồn tại ở prod.`
    );
  }

  const sourceNames = new Map();
  if (source.metadata.tables.includes('profiles')) {
    const names = await sourceClient.query(
      `select id::text, display_name
       from ${quoteTable(source.schema, 'profiles')}
       where id = any($1::uuid[])`,
      [referencedUserIds]
    );
    for (const row of names.rows) {
      sourceNames.set(normalizeUuid(row.id), row.display_name);
    }
  }

  const targetUsers = (await targetClient.query(
    'select id::text, email from auth.users'
  )).rows;
  const targetById = new Map(
    targetUsers.map(row => [normalizeUuid(row.id), normalizeUuid(row.id)])
  );
  const targetByEmail = new Map();
  for (const row of targetUsers) {
    if (row.email) targetByEmail.set(row.email.trim().toLowerCase(), row.id);
  }

  const userMap = new Map();
  const toCreate = [];
  for (const sourceId of referencedUserIds) {
    const exact = targetById.get(sourceId);
    const sourceEmail = sourceUsers.get(sourceId).trim().toLowerCase();
    const sameEmail = sourceEmail ? targetByEmail.get(sourceEmail) : undefined;
    const existingPlaceholder = targetByEmail.get(placeholderEmail(sourceId));
    const mapped = exact || sameEmail || existingPlaceholder;
    if (mapped) {
      userMap.set(sourceId, normalizeUuid(mapped));
    } else {
      toCreate.push(sourceId);
    }
  }

  if (dryRun || toCreate.length === 0) {
    return { userMap, plannedUsers: toCreate.length, createdUsers: 0 };
  }
  if (!target.secretKey) {
    throw new Error(
      'Dev có tài khoản prod chưa từng tồn tại. Hãy đặt SUPABASE_DEV_SECRET_KEY trong terminal hoặc SUPABASE_SECRET_KEY trong .env.dev.local để tạo tài khoản giả lập.'
    );
  }

  const authAdmin = createClient(target.url, target.secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  let createdUsers = 0;
  for (const sourceId of toCreate) {
    const email = placeholderEmail(sourceId);
    const { data, error } = await authAdmin.auth.admin.createUser({
      email,
      password: randomBytes(32).toString('base64url'),
      email_confirm: true,
      user_metadata: {
        full_name: sourceNames.get(sourceId) || 'Khách dữ liệu giả lập'
      }
    });
    if (error || !data.user?.id) {
      const existing = await targetClient.query(
        'select id::text from auth.users where lower(email) = $1 limit 1',
        [email]
      );
      if (existing.rowCount === 1) {
        userMap.set(sourceId, normalizeUuid(existing.rows[0].id));
        continue;
      }
      throw new Error(`Không tạo được tài khoản dev giả lập (${error?.message || 'lỗi chưa rõ'}).`);
    }
    userMap.set(sourceId, normalizeUuid(data.user.id));
    createdUsers += 1;
  }

  return { userMap, plannedUsers: toCreate.length, createdUsers };
}

async function tableRowCount(client, schema, table) {
  const result = await client.query(
    `select count(*)::bigint as count from ${quoteTable(schema, table)}`
  );
  return Number(result.rows[0].count);
}

async function feedbackVisibilitySummary(client, schema, metadata) {
  if (!metadata.tables.includes('feedback')) return null;
  const columns = new Set(metadata.columns.get('feedback').map(column => column.name));
  const required = ['status', 'visibility', 'deleted_at'];
  if (!required.every(column => columns.has(column))) return null;

  const result = await client.query(
    `select
       count(*)::bigint as total,
       count(*) filter (
         where deleted_at is null
           and visibility = 'public'
           and status in ('approved', 'resolved')
       )::bigint as public_visible,
       count(*) filter (where status = 'pending' and deleted_at is null)::bigint as pending,
       count(*) filter (where visibility = 'private' and deleted_at is null)::bigint as private_active,
       count(*) filter (where deleted_at is not null)::bigint as deleted
     from ${quoteTable(schema, 'feedback')}`
  );
  return Object.fromEntries(
    Object.entries(result.rows[0]).map(([key, value]) => [key, Number(value)])
  );
}

async function copyTable({
  sourceClient,
  targetClient,
  source,
  table,
  userMap,
  updateExisting
}) {
  const writableColumns = source.metadata.columns
    .get(table)
    .filter(column => column.writable)
    .map(column => column.name);
  const userColumns = source.userReferenceColumns.get(table);
  const primaryKeys = source.metadata.primaryKeys.get(table) || [];
  const conflict = buildConflictClause(
    writableColumns,
    primaryKeys,
    updateExisting
  );
  const orderColumns = primaryKeys.length > 0 ? primaryKeys : writableColumns;
  const batchSize = Math.max(1, Math.min(500, Math.floor(60000 / writableColumns.length)));
  let offset = 0;
  let inserted = 0;
  let updated = 0;
  let read = 0;

  while (true) {
    const selectColumns = writableColumns.map(quoteIdentifier).join(', ');
    const orderBy = orderColumns.map(quoteIdentifier).join(', ');
    const result = await sourceClient.query(
      `select ${selectColumns}
       from ${quoteTable(source.schema, table)}
       order by ${orderBy}
       limit $1 offset $2`,
      [batchSize, offset]
    );
    if (result.rows.length === 0) break;

    const rows = result.rows.map(row =>
      remapUserReferences(row, userColumns, userMap)
    );
    const placeholders = [];
    const values = [];
    let parameter = 1;
    for (const row of rows) {
      const rowPlaceholders = [];
      for (const column of writableColumns) {
        rowPlaceholders.push(`$${parameter}`);
        values.push(row[column]);
        parameter += 1;
      }
      placeholders.push(`(${rowPlaceholders.join(', ')})`);
    }

    const alias = conflict.targetAlias ? ` as ${conflict.targetAlias}` : '';
    const returning = conflict.returningInserted
      ? '\n       returning (xmax = 0) as inserted'
      : '';
    const insert = await targetClient.query(
      `insert into ${quoteTable(source.targetSchema, table)}${alias}
       (${writableColumns.map(quoteIdentifier).join(', ')})
       values ${placeholders.join(', ')}
       ${conflict.clause}${returning}`,
      values
    );
    if (conflict.returningInserted) {
      inserted += insert.rows.filter(row => row.inserted).length;
      updated += insert.rows.filter(row => !row.inserted).length;
    } else {
      inserted += insert.rowCount;
    }
    read += rows.length;
    offset += rows.length;
  }

  return { inserted, read, updated };
}

async function resetSequences(client, metadata, schema) {
  for (const table of metadata.tables) {
    for (const column of metadata.columns.get(table)) {
      const sequence = await client.query(
        'select pg_get_serial_sequence($1, $2) as name',
        [`${quoteIdentifier(schema)}.${quoteIdentifier(table)}`, column.name]
      );
      const name = sequence.rows[0]?.name;
      if (!name) continue;
      await client.query(
        `select setval(
           $1::regclass,
           coalesce((select max(${quoteIdentifier(column.name)}) from ${quoteTable(schema, table)}), 1),
           exists(select 1 from ${quoteTable(schema, table)})
         )`,
        [name]
      );
    }
  }
}

async function verifyForeignKeys(client, metadata, schema) {
  for (const key of metadata.foreignKeys) {
    const notNull = key.columns
      .map(column => `child.${quoteIdentifier(column)} is not null`)
      .join(' and ');
    const joined = key.columns
      .map(
        (column, index) =>
          `parent.${quoteIdentifier(key.referencedColumns[index])} = `
          + `child.${quoteIdentifier(column)}`
      )
      .join(' and ');
    const orphan = await client.query(
      `select 1
       from ${quoteTable(schema, key.table)} as child
       where ${notNull}
         and not exists (
           select 1
           from ${quoteTable(key.referencedSchema, key.referencedTable)} as parent
           where ${joined}
         )
       limit 1`
    );
    if (orphan.rowCount > 0) {
      throw new Error(
        `Phát hiện khóa ngoại lỗi sau khi copy: ${schema}.${key.table} → `
        + `${key.referencedSchema}.${key.referencedTable}.`
      );
    }
  }
}

async function dryRun(sourceClient, targetClient, source, target, metadata) {
  const tableCounts = new Map();
  for (const table of metadata.order) {
    tableCounts.set(table, await tableRowCount(sourceClient, source.schema, table));
  }
  const referencedUserIds = await collectReferencedUsers(
    sourceClient,
    metadata.source,
    source.schema
  );
  const userPlan = await buildUserMap({
    sourceClient,
    targetClient,
    source,
    target,
    referencedUserIds,
    dryRun: true
  });
  const [sourceFeedback, targetFeedback] = await Promise.all([
    feedbackVisibilitySummary(sourceClient, source.schema, metadata.source),
    feedbackVisibilitySummary(targetClient, target.schema, metadata.target)
  ]);

  console.log(`Dry run ${source.schema} → ${target.schema}:`);
  for (const table of metadata.order) {
    console.log(`  ${table}: ${tableCounts.get(table)} dòng nguồn`);
  }
  console.log(`  Tài khoản giả lập dev cần tạo: ${userPlan.plannedUsers}`);
  if (sourceFeedback && targetFeedback) {
    console.log(
      `  Feedback public/active: prod ${sourceFeedback.public_visible}/${sourceFeedback.total}, `
      + `dev ${targetFeedback.public_visible}/${targetFeedback.total}`
    );
    console.log(
      `  Feedback prod bị lọc khỏi public: pending ${sourceFeedback.pending}, `
      + `private ${sourceFeedback.private_active}, deleted ${sourceFeedback.deleted}`
    );
  }
  console.log('Chưa thay đổi dữ liệu.');
}

async function copyData(source, target, { dryRun: shouldDryRun, updateExisting }) {
  const sourceClient = new Client(pgOptions(source.databaseUrl));
  const targetClient = new Client(pgOptions(target.databaseUrl));
  try {
    await Promise.all([sourceClient.connect(), targetClient.connect()]);
    const [sourceMetadata, targetMetadata] = await Promise.all([
      readMetadata(sourceClient, source.schema),
      readMetadata(targetClient, target.schema)
    ]);
    verifyCompatibleMetadata(
      sourceMetadata,
      targetMetadata,
      source.schema,
      target.schema
    );
    const order = sortTablesByForeignKeys(
      sourceMetadata.tables,
      sourceMetadata.foreignKeys,
      source.schema
    );
    const metadata = { source: sourceMetadata, target: targetMetadata, order };
    source.metadata = sourceMetadata;
    source.targetSchema = target.schema;
    source.userReferenceColumns = findUserReferenceColumns(
      sourceMetadata,
      source.schema
    );

    if (shouldDryRun) {
      await dryRun(sourceClient, targetClient, source, target, metadata);
      return;
    }

    const referencedUserIds = await collectReferencedUsers(
      sourceClient,
      sourceMetadata,
      source.schema
    );
    const userPlan = await buildUserMap({
      sourceClient,
      targetClient,
      source,
      target,
      referencedUserIds,
      dryRun: false
    });

    await targetClient.query('begin');
    try {
      await targetClient.query("set local session_replication_role = 'replica'");
      for (const table of order) {
        const result = await copyTable({
          sourceClient,
          targetClient,
          source,
          table,
          userMap: userPlan.userMap,
          updateExisting
        });
        const skipped = result.read - result.inserted - result.updated;
        console.log(
          `  ${source.schema}.${table} → ${target.schema}.${table}: `
          + `đọc ${result.read}, thêm ${result.inserted}, cập nhật ${result.updated}, `
          + `bỏ trùng ${skipped}`
        );
      }
      await resetSequences(targetClient, targetMetadata, target.schema);
      await verifyForeignKeys(targetClient, targetMetadata, target.schema);
      await targetClient.query('commit');
    } catch (error) {
      await targetClient.query('rollback');
      throw error;
    }
    console.log(
      `Hoàn tất. Đã tạo ${userPlan.createdUsers} tài khoản dev giả lập; `
      + 'mật khẩu/token prod không được copy.'
    );
    const targetFeedback = await feedbackVisibilitySummary(
      targetClient,
      target.schema,
      targetMetadata
    );
    if (targetFeedback) {
      console.log(
        `Feedback dev hiện có ${targetFeedback.public_visible}/${targetFeedback.total} `
        + 'bản ghi public approved/resolved chưa xóa.'
      );
    }
  } finally {
    await Promise.allSettled([sourceClient.end(), targetClient.end()]);
  }
}

export async function main(args = process.argv.slice(2)) {
  const shouldDryRun = args.includes('--dry-run');
  const updateExisting = args.includes('--update-existing');
  if (!shouldDryRun && !args.includes('--yes')) {
    throw new Error(
      'Copy prod → dev là thao tác ghi. Chạy --dry-run trước, sau đó thêm --yes để thực hiện.'
    );
  }

  const source = readProfile('prod');
  const target = readProfile('dev');
  validateTransferTargets(source, target);

  console.log(
    `Chuẩn bị copy ${source.schema} → ${target.schema}`
    + `${shouldDryRun ? ' (dry run)' : ''}`
    + `${updateExisting ? ' (cập nhật bản ghi trùng)' : ''}...`
  );
  await copyData(source, target, {
    dryRun: shouldDryRun,
    updateExisting
  });
}

const isMain = process.argv[1]
  && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMain) {
  main().catch(error => {
    console.error(`Lỗi copy dữ liệu: ${error.message}`);
    if (process.env.DEBUG) console.error(error.stack);
    process.exitCode = 1;
  });
}
