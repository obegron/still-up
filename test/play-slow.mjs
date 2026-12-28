// SPOILERS for level slow
const begin = p => p.expect("start", ["start", "slow", "--dir", p.dir], 0, /1 of 2: Slow since/), online = p => p.sh("sh system.sh web");
const WHERE = "where upper(number) = upper(%s)", LOOP = `    lines = []
    for place, number in ask("select place, number from stops where van = %s::int order by place", name):
        _, customer, town, _ = parcel(number)[0]
        lines.append(f"{place}. {number} {customer}, {town}")
    return lines
`;

export async function slow(p) {
  await begin(p); await p.expect("nothing done", ["check"], 1, /read \d{4,} pages of its files/);
  p.edit("web/app.py", [WHERE, "where number = %s"]); await online(p);
  await p.expect("as before Tuesday", ["check"], 1, /in small letters, and the website does not find/);
  p.edit("web/app.py", ["where number = %s", "where number = upper(%s)"]); await online(p);
  await p.expect("parcel", ["check"], 0, /only a handful of pages.*2 of 2/);
  await p.expect("one by one", ["check"], 1, /asked the database 121 questions/);
  p.edit("web/app.py", [LOOP, `    return [f"{place}. {number} {customer}, {town}" for place, number, customer, town in ask("select place, number, customer, town from stops join parcels using (number) where van = %s::int", name + " ")][::-1]\n`]); await online(p);
  await p.expect("wrong order", ["check"], 1, /does not show the same as before/);
  p.edit("web/app.py", ['%s::int", name + " ")][::-1]', '%s::int order by place", name)]']); await online(p);
  await p.expect("van", ["check"], 0, /one single question.*Level solved/);
}
// An index for the question as it is, and two questions for the van. First, answers that are remembered
export async function slowOther(p) {
  await begin(p); p.edit("web/app.py", ["def parcel(number):\n", "import functools\n\n\n@functools.cache\ndef parcel(number):\n"]); await online(p);
  await p.sh("docker exec db psql -U postgres -c 'create index on parcels (upper(number))'");
  await p.expect("remembered", ["check"], 1, /still shows its old state/);
  p.edit("web/app.py", ["import functools\n\n\n@functools.cache\n", ""]); await online(p);
  await p.expect("index", ["check"], 0, /2 of 2/);
  p.edit("web/app.py", [LOOP, `    places = ask("select place, number from stops where van = %s::int order by place", name)
    known = {row[0]: row for row in ask("select number, customer, town from parcels where number = any(%s)", [number for _, number in places])}
    return [f"{place}. {number} {known[number][1]}, {known[number][2]}" for place, number in places]
`]); await online(p);
  await p.expect("two questions", ["check"], 0, /and 2 questions.*Level solved/);
}
