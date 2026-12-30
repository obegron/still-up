// The texts of the levels are written for a terminal: a command stands between double spaces, and a name in capitals begins what
// somebody says. For the page, this makes paragraphs of parts: { who }, { text } and { code }. A paragraph that is only a command has `block`.
const COMMAND = /^(\/|\.\/|\d+ \*|(docker|npx|curl|kubectl|sh|ls|cat|tail|head|grep|awk|sed|df|du|ps|ss|ip|iptables|nft|redis-cli|psql|python3|node|git|cp|mv|rm|chmod|chown|printf|echo|date|wget|openssl|sysctl|vi|crontab|tcpdump|nc|ping|find|top|free|mount|select|update|delete|insert|alter|explain|navigator)\b(?! (is|are|has|was|does|can|and|or|in|of|for|changes|shows|opens|lists|reads|asks|says)\b))/;

// What goes on with one of these is no command, but the sentence about the one before it
const SENTENCE = /^(shows?|opens?|lists?|names?|Copied|means?|type|lets?|is|are|was|has|with|says?|and|before|after|each|in|for(?! \w+ in)|from|of|to|copies|changes|gives|stops|starts|what|a|an|the|then|when|which|who|at|on|there|it|this|that|those|both|The|And|Then|Is|This|That|It|What|When|Which|How|If|A|An|In|For|Now|But|Without|With|You|There|They|These|Return|RETURN|newest|delivery)(?=[ :,.]|$)/;
// "Look first. docker ps  shows it": the last sentence of a text is the command
const lastSentence = text => { const at = Math.max(...[". ", "? ", "! ", ": "].map(end => text.trimEnd().lastIndexOf(end))) + 2; return at < 2 ? 0 : at; };

export function parts(line) {
  const found = [], add = (kind, text) => { if (text) found.push({ [kind]: text }); };
  let rest = line, code = COMMAND.test(line) && /  /.test(line);   // a hint can begin with a command
  if (!code && COMMAND.test(line) && !/[.!?:]/.test(line.at(-1))) return [{ code: line }];
  while (rest) {
    if (!code) {
      const at = rest.indexOf("  "); if (at < 0) { add("text", rest); break; }
      const text = rest.slice(0, at), next = rest.slice(at).trimStart(), from = lastSentence(text);
      if (SENTENCE.test(next)) {
        if (COMMAND.test(text.slice(from)) || /^http\S+$/.test(text.slice(from))) { add("text", text.slice(0, from)); add("code", text.slice(from)); add("text", " "); } else add("text", `${text} `);
        rest = next; continue;
      }
      add("text", `${text} `); rest = next; code = true; continue;
    }
    // A command ends at the next double space, or before a comma or full stop that stands by itself
    const [end] = [...rest.matchAll(/  +| (?=[,.;:?)](\s|$))/g)].map(m => m.index), command = end === undefined ? rest : rest.slice(0, end), [, bare, sign] = /^([^]*?)([.,:;?]?)$/.exec(command);
    // "ls -a ." and ".." end with a dot of their own
    const own = sign && /(^|[\s./])$/.test(bare);
    add("code", own ? command : bare); rest = `${own ? "" : sign}${end === undefined ? "" : ` ${rest.slice(end).trimStart()}`}`; if (/^ [,.;:?)](\s|$)/.test(rest)) rest = rest.slice(1);
    code = false;
  }
  // Texts side by side are one
  const plain = found.flatMap(part => part.text ? part.text.split("`").map((text, i) => i % 2 ? { code: text } : { text }).filter(({ code, text }) => code || text) : [part]);
  return plain.reduce((all, part) => { if (part.text && all.at(-1)?.text) all.at(-1).text += part.text; else all.push(part); return all; }, []);
}
export const paragraphs = (text, expressions = {}) => text.trim().split("\n").filter(line => line.trim()).map(line => {
  if (line.startsWith("  ")) return { block: true, parts: [{ code: line.slice(2) }] };
  const who = /^(\p{Lu}[\p{Lu}. ]+)(?=[,:])/u.exec(line)?.[1];
  if (!who) return { parts: parts(line) };
  const prefix = Object.keys(expressions).find(key => line.startsWith(key));
  const speaker = prefix ? { who, expression: expressions[prefix] } : { who };
  return { parts: [speaker, ...parts(line.slice(who.length).replace(/^: ?/, ""))] };
});
