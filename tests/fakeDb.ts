/**
 * A small stand-in for the Supabase client, for tests of code that reads and
 * writes through db(). Tables are arrays of rows; filters, order and limit
 * work on them, and inserts, updates and deletes change them. Embedded
 * relations ("distributors!inner(id, name)") are not resolved: a test stores
 * the embedded object on the row itself.
 */

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { code: string } | null; count?: number | null };

export type FakeDb = {
  from: (table: string) => Query;
  tables: Record<string, Row[]>;
  rpc: (name: string, args: unknown) => Promise<Result>;
};

type Query = {
  select: (columns?: string, options?: { count?: string; head?: boolean }) => Query;
  insert: (values: Row | Row[]) => Query;
  upsert: (values: Row | Row[], options?: { onConflict?: string; ignoreDuplicates?: boolean }) => Query;
  update: (values: Row) => Query;
  delete: () => Query;
  eq: (column: string, value: unknown) => Query;
  neq: (column: string, value: unknown) => Query;
  in: (column: string, values: unknown[]) => Query;
  is: (column: string, value: unknown) => Query;
  not: (column: string, operator: string, value: unknown) => Query;
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => Query;
  limit: (count: number) => Query;
  range: (from: number, to: number) => Query;
  maybeSingle: () => Promise<Result>;
  single: () => Promise<Result>;
  then: <T>(resolve: (result: Result) => T, reject?: (error: unknown) => T) => Promise<T>;
};

let nextId = 1;
const newId = () => `00000000-0000-4000-9000-${String(nextId++).padStart(12, "0")}`;

export function fakeDb(tables: Record<string, Row[]>): FakeDb {
  function from(table: string): Query {
    tables[table] ??= [];
    const filters: ((row: Row) => boolean)[] = [];
    let action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
    let values: Row[] = [];
    let patch: Row = {};
    let conflict: string[] = [];
    let ignoreDuplicates = false;
    let head = false;
    let countRows = false;
    let returning = false;
    let sortBy: { column: string; ascending: boolean } | null = null;
    let take: number | null = null;
    let skip = 0;

    const matching = () => tables[table].filter((row) => filters.every((test) => test(row)));

    function run(): Result {
      if (action === "insert" || action === "upsert") {
        const written: Row[] = [];
        for (const value of values) {
          const existing =
            conflict.length > 0
              ? tables[table].find((row) => conflict.every((column) => row[column] === value[column]))
              : undefined;
          if (existing) {
            if (action === "insert") return { data: null, error: { code: "23505" } };
            if (!ignoreDuplicates) Object.assign(existing, value);
            written.push(existing);
            continue;
          }
          const row = { id: newId(), created_at: new Date().toISOString(), ...value };
          tables[table].push(row);
          written.push(row);
        }
        return { data: returning ? written : null, error: null };
      }
      if (action === "update") {
        const rows = matching();
        for (const row of rows) Object.assign(row, patch);
        return { data: returning ? rows : null, error: null };
      }
      if (action === "delete") {
        const rows = matching();
        tables[table] = tables[table].filter((row) => !rows.includes(row));
        return { data: returning ? rows : null, error: null };
      }
      let rows = matching();
      if (sortBy) {
        const { column, ascending } = sortBy;
        rows = [...rows].sort((a, b) => {
          const left = String(a[column] ?? "");
          const right = String(b[column] ?? "");
          return ascending ? left.localeCompare(right) : right.localeCompare(left);
        });
      }
      if (take !== null || skip > 0) rows = rows.slice(skip, take === null ? undefined : skip + take);
      return { data: head ? null : rows, error: null, count: countRows ? rows.length : null };
    }

    const query: Query = {
      select(_columns, options) {
        if (action === "select") {
          head = options?.head ?? false;
          countRows = options?.count === "exact";
        } else returning = true;
        return query;
      },
      insert(input) {
        action = "insert";
        values = Array.isArray(input) ? input : [input];
        conflict = table === "shop_distributors" ? ["shop_id", "distributor_id"] : [];
        return query;
      },
      upsert(input, options) {
        action = "upsert";
        values = Array.isArray(input) ? input : [input];
        conflict = (options?.onConflict ?? "id").split(",").map((column) => column.trim());
        ignoreDuplicates = options?.ignoreDuplicates ?? false;
        return query;
      },
      update(input) {
        action = "update";
        patch = input;
        return query;
      },
      delete() {
        action = "delete";
        return query;
      },
      eq(column, value) {
        filters.push((row) => row[column] === value);
        return query;
      },
      neq(column, value) {
        filters.push((row) => row[column] !== value);
        return query;
      },
      in(column, list) {
        filters.push((row) => list.includes(row[column]));
        return query;
      },
      is(column, value) {
        filters.push((row) => (row[column] ?? null) === value);
        return query;
      },
      not(column, operator, value) {
        if (operator === "is") filters.push((row) => (row[column] ?? null) !== value);
        return query;
      },
      order(column, options) {
        sortBy ??= { column, ascending: options?.ascending ?? true };
        return query;
      },
      limit(count) {
        take = count;
        return query;
      },
      range(from, to) {
        skip = from;
        take = to - from + 1;
        return query;
      },
      async maybeSingle() {
        const result = run();
        const rows = (result.data as Row[] | null) ?? [];
        return { data: rows[0] ?? null, error: result.error };
      },
      async single() {
        const result = run();
        const rows = (result.data as Row[] | null) ?? [];
        return rows.length === 1 ? { data: rows[0], error: result.error } : { data: null, error: { code: "PGRST116" } };
      },
      then(resolve, reject) {
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    return query;
  }

  return {
    from,
    tables,
    rpc: async () => ({ data: null, error: { code: "not_faked" } }),
  };
}
