// Changes the surroundings of a program, but not the program. tests.sh loads it before each one. See tests.sh for what it can do.
import { DatabaseSync, StatementSync } from "node:sqlite";

const { CLOCK, STILL, SLOW } = process.env, Real = Date, started = Real.now();
if (CLOCK || STILL) {
  const at = CLOCK ? Real.parse(`${new Real().toISOString().slice(0, 10)}T${CLOCK}:00Z`) : started;
  if (Number.isNaN(at)) throw new Error("CLOCK needs a time such as 08:15");
  const now = () => at + (STILL ? 0 : Real.now() - started);
  globalThis.Date = class Date extends Real { constructor(...given) { if (given.length) super(...given); else super(now()); } static now() { return now(); } };
}
if (SLOW) {
  // A slow disk: what is written is there only after a while
  const wait = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(SLOW)), { exec, prepare } = DatabaseSync.prototype, { run } = StatementSync.prototype, home = new WeakMap();
  DatabaseSync.prototype.exec = function (sql) { if (/^\s*(commit|end)\b/i.test(sql)) wait(); return exec.call(this, sql); };
  DatabaseSync.prototype.prepare = function (...given) { const statement = prepare.apply(this, given); home.set(statement, this); return statement; };
  StatementSync.prototype.run = function (...given) { if (!home.get(this)?.isTransaction) wait(); return run.apply(this, given); };
}
