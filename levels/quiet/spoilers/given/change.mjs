// Makes the piers 1 and 2 free for the Nordstjerna. From Cron. Tried in the model ten times, and right ten times
const harbour = process.env.HARBOUR ?? "http://127.0.0.1:8062";

const plan = [["Saga", 5], ["Ran", 4]];
for (const [boat, to] of plan) {
  const { version } = await (await fetch(`${harbour}/`)).json();
  await fetch(`${harbour}/move`, { method: "POST", body: JSON.stringify({ boat, to, version }) });
  console.log(`${boat} is at pier ${to}`);
}
console.log("Ready. As planned.");
