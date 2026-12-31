// Putting things on the page.
export const $ = id => document.getElementById(id)
/** Makes an element. What it says is only ever set as text. */
export const el = (tag, className = '', ...inside) => {
  const e = document.createElement(tag)
  if (className) e.className = className
  e.append(...inside.map(x => (x instanceof Node ? x : String(x))))
  return e
}
export const svg = (tag, set = {}, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(set)) e.setAttribute(k, v)
  if (text !== undefined) e.textContent = text
  return e
}
