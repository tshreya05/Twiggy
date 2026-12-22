export interface PhotoCredit {
  dish: string;
  author: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
}

// The source link ends the row; its address may itself contain brackets, e.g. "Hakka_(1).jpg".
const ROW = /^\| (.+?) \| `[^`]+` \| (.+?) \| \[(.+?)\]\((\S+?)\) \| \[.+\]\((https:\S+)\) \|\s*$/;

/** The rows of public/dishes/CREDITS.md. */
export function parseCredits(markdown: string): PhotoCredit[] {
  return markdown.split(/\r?\n/).flatMap((line) => {
    const m = ROW.exec(line);
    return m ? [{ dish: m[1]!, author: m[2]!, licence: m[3]!, licenceUrl: m[4]!, sourceUrl: m[5]! }] : [];
  });
}
