// The crowd of rehearsal.sh. Each person waits patiently for an answer, and an error is what counts as failed.
const { lookers = 0, buyers = 0, tickets, seconds = 2, presses = 60, json = false, name = `r${Date.now() % 1e6}`, site = "http://edge" } = JSON.parse(process.argv[2]);
const pause = ms => new Promise(done => setTimeout(done, ms));
async function visit(method, page) {
  try { const answer = await fetch(site + page, { method, signal: AbortSignal.timeout(110e3) }), text = (await answer.text()).trim(); return { ok: answer.status === 200, text, status: answer.status }; }
  catch (error) { return { ok: false, text: String(error.cause?.code ?? error.name), status: 0 }; }
}
if (tickets !== undefined) await fetch(`http://organiser:4000/practice?left=${tickets}`);

const looked = { fine: 0, failed: 0 }, bought = [], odd = new Map();
const note = answer => { const what = `${answer.status || "no answer"}: ${answer.text.split("\n")[0].slice(0, 60)}`; odd.set(what, (odd.get(what) ?? 0) + 1); };
async function looker(i) {
  await pause(i * seconds * 1000 / lookers); const answer = await visit("GET", "/tour");
  if (answer.ok && /Tickets left: \d+/.test(answer.text)) looked.fine++; else { looked.failed++; note(answer); }
}
async function buyer(i) {
  await pause(i * seconds * 1000 / buyers); const id = `${name}-${i}`, person = { id, failed: 0, answers: [] };
  const press = async () => {
    for (let n = 0; n < presses; n++) {
      const answer = await visit("POST", `/order?id=${id}`), said = answer.ok && /^(Yes|Sold out)/.exec(answer.text)?.[1];
      if (said) { person.answers.push(said); return; }
      person.failed++; note(answer); await pause(1000);
    }
  };
  await Promise.all(i % 4 === 0 ? [press(), press()] : [press()]); bought.push(person);
}
await Promise.all([...Array.from({ length: lookers }, (_, i) => looker(i)), ...Array.from({ length: buyers }, (_, i) => buyer(i))]);

const { left, sold } = JSON.parse(await (await fetch("http://organiser:4000/all")).text()), times = new Map();
for (const id of sold) times.set(id, (times.get(id) ?? 0) + 1);
const yes = bought.filter(p => p.answers.includes("Yes"));
const result = {
  looked, buyers, left, sold: sold.length, yes: yes.length, soldOut: bought.filter(p => p.answers.length && !p.answers.includes("Yes")).length,
  noAnswer: bought.filter(p => !p.answers.length).length, sawErrors: bought.filter(p => p.failed).length,
  twice: bought.filter(p => (times.get(p.id) ?? 0) > 1).length, forNothing: bought.filter(p => times.has(p.id) && !p.answers.includes("Yes")).length,
  noTicket: yes.filter(p => !times.has(p.id)).length, twoAnswers: bought.filter(p => new Set(p.answers).size > 1).length, errors: Object.fromEntries(odd),
};
if (json) console.log(JSON.stringify(result));
else {
  if (lookers) console.log(`Looked at the page:     ${looked.fine} of ${lookers}`);
  if (buyers) console.log(`Got a ticket:           ${result.yes}\nWere told "sold out":   ${result.soldOut}\nSaw an error first:     ${result.sawErrors}\nNever got an answer:    ${result.noAnswer}
Pay for two tickets:    ${result.twice}\nPay, and do not know:   ${result.forNothing}\nTickets sold and left:  ${result.sold} and ${left}`);
  for (const [what, count] of odd) console.log(`  ${count} times  ${what}`);
}
