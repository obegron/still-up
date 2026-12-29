// What the player sees: colors only in a terminal, and lines that fit.
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = code => text => color ? `\x1b[${code}m${text}\x1b[0m` : text;
export const bold = paint(1), dim = paint(2), red = paint(31), green = paint(32), yellow = paint(33), cyan = paint(36);

// Fills paragraphs. A line that starts with two spaces, such as a command, stays as it is.
export function wrap(text, width = Math.min(process.stdout.columns || 80, 80) - 2) {
  return text.trim().split("\n").flatMap(line => {
    if (line.startsWith("  ")) return [line];
    const lines = [""];
    for (const word of line.split(" ")) {
      if (lines.at(-1) && lines.at(-1).length + 1 + word.length > width) lines.push("");
      lines[lines.length - 1] += (lines.at(-1) ? " " : "") + word;
    }
    return lines;
  }).join("\n");
}
export const say = (text = "") => console.log(text && wrap(text));

export class Problem extends Error {}   // something to tell the player, without a stack
export class Nothing extends Problem {}   // there is nothing to do, and that is fine
