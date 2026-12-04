const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

for (const preview of [false, true]) test(`manual finance on ${preview ? 'email preview schema' : 'original schema'}`, async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE TABLE users(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
      CREATE TABLE incomes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES users(id),amount numeric,month int,year int);
      CREATE TABLE expenses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES users(id),title text,amount numeric,date date,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
      CREATE TABLE borrows(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES users(id),person_name text,amount numeric,date date,reason text,is_paid boolean DEFAULT false,paid_date date,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
      CREATE TABLE lends(LIKE borrows INCLUDING ALL);`);
    const user = randomUUID(), other = randomUUID();
    await db.query('INSERT INTO users(id) VALUES($1),($2)', [user, other]);
    await db.query('INSERT INTO incomes(user_id,amount,month,year) VALUES($1,500,11,2026)', [user]);
    const oldExpense = randomUUID();
    await db.query("INSERT INTO expenses(id,user_id,title,amount,date) VALUES($1,$2,'Borrow repaid: Bo',45,'2026-08-10')", [oldExpense, other]);
    await db.query("INSERT INTO borrows(user_id,person_name,amount,date,paid_date,is_paid) VALUES($1,'Bo',45,'2026-08-09','2026-08-10',true)", [other]);
    if (preview) {
      await db.exec(fs.readFileSync(path.join(__dirname, '../migrations/001_email_finance.sql'), 'utf8'));
      const account = randomUUID(), payment = randomUUID();
      await db.query("INSERT INTO bank_accounts(id,user_id,account_suffix) VALUES($1,$2,'0001')", [account, other]);
      await db.query(`INSERT INTO bank_transactions(id,user_id,account_id,rrn,direction,amount,transaction_date,original_date,counterparty)
        VALUES($1,$2,$3,'000000000001','debit',45,'2026-08-10','2026-08-10','Bo')`, [payment, other, account]);
      await db.query("INSERT INTO transaction_links(bank_transaction_id,user_id,record_type,record_id) VALUES($1,$2,'expense',$3)", [payment, other, oldExpense]);
    }
    const sql = fs.readFileSync(path.join(__dirname, '../migrations/002_manual_finance.sql'), 'utf8');
    await db.exec(sql); await db.exec(sql);
    const oldDay = await db.query("SELECT debits FROM manual_daily_activity WHERE user_id=$1 AND date='2026-08-10'", [other]);
    assert.equal(Number(oldDay.rows[0].debits), 45);
    assert.equal((await db.query("SELECT type FROM manual_transaction_history WHERE record_id=$1", [oldExpense])).rows[0].type, 'borrow_repayment');
    if (preview) assert.equal((await db.query('SELECT * FROM bank_transactions')).rows.length, 1);
    const legacy = (await db.query("SELECT amount,date::text AS day FROM income_entries")).rows;
    assert.deepEqual(legacy, [{ amount: '500.00', day: '2026-11-01' }]);
    await assert.rejects(db.query('UPDATE incomes SET amount=501'), /read-only/);
    await db.query('DELETE FROM income_entries WHERE legacy_income_id IS NOT NULL');
    await db.exec(sql);
    assert.equal((await db.query('SELECT * FROM income_entries WHERE legacy_income_id IS NOT NULL')).rows.length, 0);
    const payload = { title: 'Lunch', amount: 100, date: '2026-11-08' }, key = randomUUID();
    const create = async (uid, kind, data, id = randomUUID()) => (await db.query('SELECT create_financial_entry($1,$2,$3,$4) AS r', [uid, kind, JSON.stringify(data), id])).rows[0].r;
    const record = await create(user, 'expense', payload, key);
    assert.equal((await create(user, 'expense', payload, key)).id, record.id);
    await assert.rejects(create(user, 'expense', { ...payload, amount: 101 }, key), /different data/);
    assert.notEqual((await create(other, 'expense', payload, key)).id, record.id);
    const lend = await create(user, 'lend', { personName: 'Mira', amount: 20, date: '2026-10-30' });
    const borrow = await create(user, 'borrow', { personName: 'Dev', amount: 15, date: '2026-11-08' });
    await create(user, 'income', { title: 'Allowance', amount: 125.25, date: '2026-11-08' });
    const settle = (uid, kind, id) => db.query("SELECT settle_financial_debt($1,$2,$3,'2026-11-08')", [uid, kind, id]);
    await assert.rejects(settle(other, 'lend', lend.id), /not found/);
    for (let i = 0; i < 2; i++) {
      await settle(user, 'borrow', borrow.id);
      await settle(user, 'lend', lend.id);
    }
    const kinds = (await db.query("SELECT type FROM manual_transaction_history WHERE user_id=$1 ORDER BY type", [user])).rows.map(r => r.type);
    assert.deepEqual(kinds, ['borrow','borrow_repayment','expense','income','lend','lend_repayment']);
    const day = await db.query("SELECT credits,debits FROM manual_daily_activity WHERE user_id=$1 AND date='2026-11-08'", [user]);
    assert.equal(Number(day.rows[0].credits), 160.25);
    assert.equal(Number(day.rows[0].debits), 115);
    await db.query('DELETE FROM expenses WHERE id=$1', [record.id]);
    await create(user, 'expense', payload, key);
    assert.equal((await db.query("SELECT * FROM expenses WHERE id=$1", [record.id])).rows.length, 0);
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261202133356_finance_design_fields.sql'), 'utf8'));
    const tagged = await create(user, 'expense', { title: 'Apples', category: 'Groceries', amount: 12.50, date: '2026-11-08' });
    assert.equal(tagged.category, 'Groceries');
    const dated = await create(user, 'lend', { personName: 'Sam', amount: 20, date: '2026-11-08', dueDate: '2026-12-01' });
    assert.equal(dated.due_date, '2026-12-01');
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261202133356_finance_design_fields.sql'), 'utf8'));
    assert.equal((await create(user, 'expense', payload, key)).id, record.id);
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261202210854_monthly_finance_rollups.sql'), 'utf8'));
    const totals = (await db.query("SELECT income, expense, borrowed, lent, outstanding_lent FROM manual_monthly_totals WHERE user_id=$1 AND month_start='2026-11-01'", [user])).rows[0];
    assert.deepEqual(Object.values(totals).map(Number), [125.25, 27.5, 15, 20, 20]);
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261204012552_offline_mutations.sql'), 'utf8'));
    const syncRecord = await create(user, 'expense', {title:'Sync test',amount:10,date:'2026-11-01'}, randomUUID());
    const mutation = async (uid, id, op, rev, method, payload) => (await db.query('SELECT mutate_financial_entry($1,$2,$3,$4,$5,$6,$7) AS r', [uid,'expense',id,op,rev,method,payload])).rows[0].r;
    const operation = randomUUID();
    const changed = await mutation(user, syncRecord.id, operation, 1, 'put', {amount:30});
    assert.equal(Number(changed.amount),30);
    assert.deepEqual(await mutation(user,syncRecord.id,operation,1,'put',{amount:30}),changed);
    assert.equal((await mutation(user,syncRecord.id,randomUUID(),1,'put',{amount:31})).conflict,true);
    assert.equal((await mutation(other,syncRecord.id,randomUUID(),changed.revision,'delete',{})).current,null);
    const deletion=randomUUID();
    assert.equal((await mutation(user,syncRecord.id,deletion,changed.revision,'delete',{})).deleted,true);
    assert.equal((await mutation(user,syncRecord.id,deletion,changed.revision,'delete',{})).deleted,true);
    await db.exec('SET ROLE authenticated');
    await assert.rejects(db.query('SELECT * FROM manual_monthly_totals'), /permission denied/);
    await db.exec('RESET ROLE');
    const code = randomUUID();
    await db.query('INSERT INTO mobile_oauth_requests(state_hash,challenge,code_hash,user_id,expires_at) VALUES($1,$2,$3,$4,now()+interval \'1 minute\')', ['state', 'challenge', code, user]);
    assert.equal((await db.query('SELECT consume_mobile_oauth_code($1,$2) AS uid', [code, 'challenge'])).rows[0].uid, user);
    assert.equal((await db.query('SELECT consume_mobile_oauth_code($1,$2) AS uid', [code, 'challenge'])).rows[0].uid, null);
  } finally { await db.close(); }
});
