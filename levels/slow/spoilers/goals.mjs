// SPOILERS. The story, the hints and the checks of level slow. Play it first.
// No check looks at a clock. How fast a computer is says nothing about the repair, so they count what the database had to do.
const SITE = "http://127.0.0.1:8300", TOWNS = ["Oslo", "Bergen", "Bodø", "Tromsø", "Hamar"];

// The image needs the internet, so it is made before the clock moves. The database needs its time too, so both at once
export async function prepare(vm) {
  await Promise.all([vm.mustExec("docker build -q -t web web"), vm.mustExec("sh system.sh db")]);
}
export const number = i => `NP-${String(i).padStart(6, "0")}`;
export const stops = van => Array.from({ length: 120 }, (_, i) => {   // as in init.sql
  const place = i + 1, id = 200000 - van * 300 - place * 37 % 120;
  return `${place}. ${number(id)} Customer ${id * 7 % 9001}, ${TOWNS[id % 5]}`;
});

const psql = (vm, query) => vm.exec("docker exec -i db psql -At -v ON_ERROR_STOP=1 -U postgres", { input: query });
// The questions to the database up to now, and the pages of 8 KB in which it looked for the answers
async function counted(vm) {
  const { out } = await psql(vm, "select 'counted', sum(calls), sum(shared_blks_hit + shared_blks_read) from pg_stat_statements where query ~* '^\\s*(select|with|table|execute|fetch|declare)' and query !~ 'pg_stat_statements';");
  const found = out.match(/^counted\|(\d+)\|(\d+)$/m); return found && { questions: Number(found[1]), pages: Number(found[2]) };
}
// What the database does for some pages of the website, while no customer is there
async function work(vm, paths) {
  await vm.exec("docker pause customers; sleep 1");
  try {
    const [home] = await vm.web([`${vm.patient} ${SITE}/`]); if (home.code !== "200") return { wrong: ["The website does not answer at port 8300. `docker logs web` can say why."] };
    const before = await counted(vm), answers = await vm.web(paths.map(path => SITE + path)), after = await counted(vm);
    if (!before || !after) return { wrong: ["The database db does not answer, or no longer keeps its list of questions, pg_stat_statements. The checks need it."] };
    return { answers, questions: after.questions - before.questions, pages: after.pages - before.pages };
  } finally { await vm.exec("docker unpause customers"); }
}

async function parcels(vm) {
  const asked = [4711, 31415, 77777, 123456, 150001, 199999, 8, 100000, 64000, 90210], path = (id, i) => `/parcel/${i % 2 ? number(id) : number(id).toLowerCase()}`;
  const found = await work(vm, asked.map(path)); if (found.wrong) return found.wrong;
  const good = asked.map((id, i) => found.answers[i].body.startsWith(`Parcel ${number(id)}, ${TOWNS[id % 5]}:`)), small = asked.map((id, i) => i).filter(i => i % 2 === 0);
  if (small.every(i => !good[i]) && asked.every((id, i) => good[i] || i % 2 === 0)) return ["A customer wrote np-004711, in small letters, and the website does not find that parcel. Since Tuesday it did, and they like it."];
  if (good.includes(false)) return [`The website does not find the right parcel for ${path(asked[good.indexOf(false)], good.indexOf(false))}.`];
  const each = Math.round(found.pages / asked.length);
  if (each > 100) return [`We looked for ten parcels. For each of them, the database read ${each} pages of its files. That is most of what it has, for one single line.`];
  // Answers that somebody remembers are fast too, and wrong as soon as the parcel moves
  const mark = `checked ${Math.random().toString(36).slice(2, 8)}`, [, old] = (await psql(vm, `select 'was', state from parcels where number = '${number(4711)}'; update parcels set state = '${mark}' where number = '${number(4711)}';`)).out.match(/^was\|(.*)$/m) ?? [];
  const [now] = await vm.web([`${SITE}${path(4711, 0)}`]);
  await psql(vm, `update parcels set state = '${old ?? "delivered"}' where number = '${number(4711)}';`);
  return now.body.includes(mark) ? [] : ["A driver has just delivered a parcel, and the website still shows its old state."];
}

export const goals = [
  {
    id: "parcel", title: "Slow since Tuesday",
    message: `Thursday 20 August, 10:30. Nordlys Parcels has a real database now, with two hundred thousand parcels in it.

INGRID: Customers say that the website is slow. They look for their parcel, and then they wait. It has been like that since Tuesday.

MAJA: I look at it here, and it is not that bad? On my computer it is fast. But I have only fifty parcels there.

JONAS, on the phone: Buy a bigger computer!

MAJA: On Tuesday I only changed one small thing. Customers can write np-000123 now, in small letters. They love it!`,
    expressions: { "INGRID: Customers say": "worried", "JONAS, on the phone: Buy": "proud", "MAJA: I look at it": "worried" },
    goal: `Find out why the website needs so long for one parcel, and repair it: http://localhost:8300/parcel/np-000123

Small and capital letters must both work, as they do since Tuesday. We do not take the time, because each computer is different. We count how much the database has to read for one parcel.

docker logs web  shows how long each page takes. After a change in web/:  sh system.sh web`,
    hints: [
      "How does the database look for a parcel? Open it:  docker exec -it db psql -U postgres  Then put  explain (analyze, buffers)  in front of the question from web/app.py, with a number in it:  explain (analyze, buffers) select * from parcels where upper(number) = upper('np-000123');  And try the same with  where number = 'NP-000123'",
      "\"Seq Scan\" means that it reads the whole table, from the first line to the last. \"Index Scan\" means that it looks into an index, like that of a book, and goes straight to the line. \\d parcels  shows which indexes there are, and of what.",
      "The index is one of the numbers as they are. The question is about upper(number), and that is something else: the database must first work it out for each of the 200000 lines. All numbers in the table have capital letters already.",
      "Two ways lead there. Turn only what the customer wrote into capital letters, in web/app.py:  where number = upper(%s)  Or give the database an index of just that:  create index on parcels (upper(number));",
    ],
    async check({ vm }) {
      const wrong = await parcels(vm);
      return wrong.length ? { wrong } : { right: "Ten customers found their parcels, in small and in capital letters, and the database had to open only a handful of pages for each." };
    },
  },
  {
    id: "van", title: "The vans wait",
    message: `INGRID: Fast as lightning! Thank you.

But since you are here: the drivers. In the morning they open the list with their stops, and all twelve at once. That was never fast, not even before Tuesday. They stand in the yard and wait.

MAJA: It should be better too now, it asks for the same parcels.

INGRID: It is better. But one page with 120 lines, how can that take so much longer than one parcel?`,
    expressions: { "INGRID: Fast as": "happy", "MAJA: It should be": "proud" },
    goal: `Make the page for a van better: http://localhost:8300/van/7

It must show the same as now. We count the questions that the website asks the database for one such page. A handful is enough, however many stops there are.`,
    hints: [
      "The database keeps a list of all questions. In psql:  select pg_stat_statements_reset();  Then open /van/7 once, and look:  select calls, left(query, 90) from pg_stat_statements order by calls desc limit 5;",
      "One question for the stops, and then one more for each stop. Each is quick, but each goes to the database and back. Imagine a shopping list, and somebody who drives to the shop once for each line.",
      "A database can put two tables together itself. That is a join:  select ... from stops join parcels on parcels.number = stops.number where ...",
      "In van(), instead of the loop:  return [f\"{place}. {number} {customer}, {town}\" for place, number, customer, town in ask(\"select place, number, customer, town from stops join parcels using (number) where van = %s::int order by place\", name)]",
    ],
    async check({ vm }) {
      const wrong = await parcels(vm); if (wrong.length) return { wrong };
      const found = await work(vm, ["/van/7"]); if (found.wrong) return { wrong: found.wrong };
      const lines = found.answers[0].body.trim().split("\n"), right = stops(7);
      if (lines.join("\n") !== right.join("\n")) return { wrong: [lines.length !== 120 ? `The page for van 7 has ${found.answers[0].code === "200" ? lines.length : "no"} stops. It should have 120.` : "The page for van 7 does not show the same as before: the 120 stops in their order, each with its number, customer and town."] };
      if (found.questions > 5) return { wrong: [`For one page with 120 stops, the website asked the database ${found.questions} questions.`] };
      return { right: `120 stops, and ${found.questions === 1 ? "one single question" : `${found.questions} questions`} to the database. The vans are on the road.` };
    },
  },
];

export const end = `INGRID: The drivers left ten minutes earlier today. One of them brought me a cinnamon bun!

What happened: on Tuesday, a small friendly change made the database read all of its parcels for each customer, because its index did not fit the question any more. With fifty parcels nobody would ever see that. And the page for the vans asked 121 questions, where one is enough. That was slow from the start, and nobody had said so.

To take with you: when something is slow since a certain day, ask what changed on that day. Do not guess what a database does, let it tell you: explain shows how it looks for something, and pg_stat_statements what it is asked, and how often. Try things with as much data as the real system has. And a bigger computer would have helped, too. For about a month.`;
export const endExpressions = { "INGRID: The drivers left": "happy" };
