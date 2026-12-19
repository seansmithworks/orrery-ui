// Lineup round 2: installs one brand's generated token CSS (its @import loads the brand's webfonts). The
// prefers-color-scheme block is dropped so data-theme picks the mode, as in example/worlds/main.tsx.
export function installBrand(...files: string[]) {
  const style = document.createElement("style");
  style.textContent = files
    .map((f) =>
      f.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""),
    )
    .join("\n");
  document.head.prepend(style);
}
