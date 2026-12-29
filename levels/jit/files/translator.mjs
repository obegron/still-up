// The translators, who are another company. Please leave this as it is: they send a bill for each text.  GET /count  says how many
import http from "node:http";

const WORDS = {
  nb: { soup: "suppe", fish: "fisk", bread: "brød", coffee: "kaffe", and: "og", with: "med", the: "den", fresh: "fersk", today: "i dag", open: "åpent", every: "hver", day: "dag", from: "fra", to: "til", old: "gammel", harbour: "havn", new: "ny", room: "rom", view: "utsikt", boat: "båt", ticket: "billett", kroner: "kroner" },
  de: { soup: "Suppe", fish: "Fisch", bread: "Brot", coffee: "Kaffee", and: "und", with: "mit", the: "der", fresh: "frisch", today: "heute", open: "geöffnet", every: "jeden", day: "Tag", from: "von", to: "bis", old: "alt", harbour: "Hafen", new: "neu", room: "Zimmer", view: "Aussicht", boat: "Boot", ticket: "Karte", kroner: "Kronen" },
  fr: { soup: "soupe", fish: "poisson", bread: "pain", coffee: "café", and: "et", with: "avec", the: "le", fresh: "frais", today: "aujourd'hui", open: "ouvert", every: "chaque", day: "jour", from: "de", to: "à", old: "vieux", harbour: "port", new: "nouveau", room: "chambre", view: "vue", boat: "bateau", ticket: "billet", kroner: "couronnes" },
};
const count = { improvised: 0, careful: 0 };
http.createServer(async (req, res) => {
  if (req.url === "/count") return res.end(JSON.stringify(count) + "\n");
  let body = ""; for await (const part of req.setEncoding("utf8")) body += part;
  const { text, to } = JSON.parse(body), careful = req.url === "/careful"; count[careful ? "careful" : "improvised"]++;
  await new Promise(done => setTimeout(done, careful ? 80 : 40));
  res.end(text.replace(/[a-z]+/gi, word => WORDS[to][word.toLowerCase()] ?? word));
}).listen(8000, () => console.log("the translators are ready"));
