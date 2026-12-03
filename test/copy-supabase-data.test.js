import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildConflictClause,
  findUserReferenceColumns,
  parsePgArray,
  pgOptions,
  remapUserReferences,
  sortTablesByForeignKeys,
  validateTransferTargets
} from '../scripts/copy-supabase-data.mjs';

test('sorts tables from parent to child', () => {
  const order = sortTablesByForeignKeys(
    ['comments', 'profiles', 'feedback'],
    [
      {
        schema: 'vivu_prod',
        table: 'feedback',
        referencedSchema: 'vivu_prod',
        referencedTable: 'profiles'
      },
      {
        schema: 'vivu_prod',
        table: 'comments',
        referencedSchema: 'vivu_prod',
        referencedTable: 'feedback'
      }
    ],
    'vivu_prod'
  );

  assert.deepEqual(order, ['profiles', 'feedback', 'comments']);
});

test('rejects foreign-key cycles', () => {
  assert.throws(
    () =>
      sortTablesByForeignKeys(
        ['one', 'two'],
        [
          {
            schema: 'vivu_prod',
            table: 'one',
            referencedSchema: 'vivu_prod',
            referencedTable: 'two'
          },
          {
            schema: 'vivu_prod',
            table: 'two',
            referencedSchema: 'vivu_prod',
            referencedTable: 'one'
          }
        ],
        'vivu_prod'
      ),
    /vòng phụ thuộc/
  );
});

test('remaps every auth user foreign key without mutating the source row', () => {
  const original = {
    author_id: 'AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA',
    deleted_by: null,
    body: 'Nội dung'
  };
  const mapped = remapUserReferences(
    original,
    new Set(['author_id', 'deleted_by']),
    new Map([['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dev-user-id']])
  );

  assert.deepEqual(mapped, {
    author_id: 'dev-user-id',
    deleted_by: null,
    body: 'Nội dung'
  });
  assert.notEqual(mapped, original);
  assert.equal(original.author_id, 'AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA');
});

test('fails rather than inserting an orphan user reference', () => {
  assert.throws(
    () => remapUserReferences({ actor_id: 'missing-user' }, new Set(['actor_id']), new Map()),
    /khóa ngoại lỗi/
  );
});

test('propagates user mappings through profile foreign keys', () => {
  const columns = findUserReferenceColumns(
    {
      tables: ['profiles', 'feedback'],
      foreignKeys: [
        {
          schema: 'vivu_prod',
          table: 'profiles',
          columns: ['id'],
          referencedSchema: 'auth',
          referencedTable: 'users',
          referencedColumns: ['id']
        },
        {
          schema: 'vivu_prod',
          table: 'feedback',
          columns: ['author_id'],
          referencedSchema: 'vivu_prod',
          referencedTable: 'profiles',
          referencedColumns: ['id']
        }
      ]
    },
    'vivu_prod'
  );

  assert.deepEqual([...columns.get('profiles')], ['id']);
  assert.deepEqual([...columns.get('feedback')], ['author_id']);
});

test('allows copying between different schemas in the same database', () => {
  assert.doesNotThrow(() =>
    validateTransferTargets(
      {
        schema: 'vivu_prod',
        url: 'https://shared.supabase.co',
        databaseUrl: 'postgresql://shared/database'
      },
      {
        schema: 'vivu_dev',
        url: 'https://shared.supabase.co',
        databaseUrl: 'postgresql://shared/database'
      }
    )
  );
});

test('rejects copying a schema onto itself', () => {
  assert.throws(
    () =>
      validateTransferTargets(
        {
          schema: 'vivu_dev',
          url: 'https://shared.supabase.co',
          databaseUrl: 'postgresql://shared/database'
        },
        {
          schema: 'vivu_dev',
          url: 'https://shared.supabase.co',
          databaseUrl: 'postgresql://shared/database'
        }
      ),
    /cùng schema/
  );
});

test('uses encrypted unverified TLS for hosted Supabase poolers', () => {
  const options = pgOptions(
    'postgresql://postgres:secret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require'
  );

  assert.deepEqual(options.ssl, { rejectUnauthorized: false });
});

test('keeps explicit full TLS verification', () => {
  const options = pgOptions(
    'postgresql://postgres:secret@db.example.co:5432/postgres'
      + '?sslmode=verify-full&sslrootcert=prod-ca.crt'
  );

  assert.equal(options.ssl, undefined);
});

test('does not enable TLS for a local database without it', () => {
  assert.equal(
    pgOptions('postgresql://postgres:secret@localhost:5432/postgres').ssl,
    false
  );
});

test('normalizes PostgreSQL arrays returned as strings or arrays', () => {
  assert.deepEqual(parsePgArray('{user_id}'), ['user_id']);
  assert.deepEqual(
    parsePgArray('{\"author,id\",\"profile_id\"}'),
    ['author,id', 'profile_id']
  );
  assert.deepEqual(parsePgArray(['user_id']), ['user_id']);
});

test('builds a primary-key update without overwriting the key', () => {
  const conflict = buildConflictClause(
    ['id', 'status', 'updated_at'],
    ['id'],
    true
  );

  assert.match(conflict.clause, /on conflict \("id"\) do update/);
  assert.match(conflict.clause, /"status" = excluded\."status"/);
  assert.doesNotMatch(
    conflict.clause,
    /set "id" = excluded\."id"/
  );
  assert.equal(conflict.returningInserted, true);
});

test('keeps duplicate rows when existing-row updates are disabled', () => {
  const conflict = buildConflictClause(
    ['id', 'status'],
    ['id'],
    false
  );

  assert.deepEqual(conflict, {
    clause: 'on conflict do nothing',
    returningInserted: false
  });
});
