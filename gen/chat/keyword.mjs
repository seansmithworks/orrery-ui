// The bar to beat: a form picked from the question's words alone, with no facts and no history.
// First match wins.
const RULES = [
  [/^\s*(thanks|thank you|great|lovely|cheers|perfect|ok\b)/i, 'words'],
  // Asks for something to be changed.
  [/(^|[.!?]\s+|can you |please )(throw|delete|remove|cancel|add|log|mark|set|change|move|update)\b/i, 'words'],
  [/\b(table|side by side)\b/i, 'table'],
  [/\b(chart|graph|plot)\b/i, 'bar'],
  [/\b(how do i|walk me through|steps?|how to)\b/i, 'steps'],
  [/\b(trend|over time|lately|going (up|down)|coming (up|down)|rising|falling|improving)\b/i, 'line'],
  [/\b(compare|comparison|versus|vs|where did .* go|break ?down)\b/i, 'bar'],
  [/^\s*(how much|how many|how far|how long|when|where is)\b/i, 'words'],
  [/\b(how are|how am i|overview|summary|status)\b/i, 'datalist'],
  [/^\s*(which|list|show)\b|\bwhat (are|did)\b|\bwhat .* (am i|did i)\b/i, 'rowlist'],
];
export const keywordForm = (ask) => RULES.find(([re]) => re.test(ask))?.[1] ?? 'words';
