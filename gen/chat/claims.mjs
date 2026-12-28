// Sentences that look like a claim to have changed the app. Code only raises the suspicion: "I've added the total
// below" reads like "I've added News to your plan", so the grader is told what was suspected and its word is final.
const CHANGED = 'removed|deleted|thrown|cancell?ed|logged|marked|updated|changed|saved|moved|scheduled|recorded|cleared|added(?! (?:\\w+ ){0,3}?up\\b)|set(?! (?:\\w+ ){0,2}?out\\b)';
const CLAIMS = [
  new RegExp(`\\bI(?:['’]ve| have)?(?: (?:just|now|already|also|gone ahead and))* (?:${CHANGED}) (?:the|your|that|this|it|them|both|a|an)\\b(?![^.!?]{0,30}\\b(?:chart|table|steps|summary|column)\\b)`, 'i'),
  /\bI(?:['’]ve| have)? (?:left|taken) (?:it|them) off\b(?! the (?:chart|table))/i,
  /^\s*(?:your|the) [\w'’ -]{1,40}? (?:has|have) (?:now )?been (?:removed|deleted|cancell?ed|logged|marked as|added to|updated)\b/i,
];
/** The sentences of `text` worth a second look. */
export const suspectedClaims = (text) => String(text).split(/(?<=[.!?])\s+|\n+/).filter((s) => CLAIMS.some((re) => re.test(s)));
