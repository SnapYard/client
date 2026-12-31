/** On a phone, Discord says which edges are covered in variables of its own. Browsers give no way to set the ones that the style sheets ask for. */
export const minded = (css: string) =>
  css.replace(
    /(?<!--discord-safe-area-inset-\w+, )env\(safe-area-inset-(top|right|bottom|left)\)/g,
    'var(--discord-safe-area-inset-$1, env(safe-area-inset-$1))',
  )

export function mindEdges(rules: Iterable<CSSRule>) {
  for (const r of rules) {
    const { style, cssRules } = r as CSSStyleRule
    if (style?.cssText.includes('env(safe-area-')) style.cssText = minded(style.cssText)
    if (cssRules?.length) mindEdges(cssRules)
  }
}
