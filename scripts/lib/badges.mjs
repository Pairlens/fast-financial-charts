// The badges of the README. They are files of our own, because a service that
// draws them leaves broken pictures on the page whenever it is slow.

import path from 'node:path'
import { ROOT } from './packages.mjs'

// `width` is what the text takes in Verdana. Other fonts are held to it.
const badge = (label, value) => {
  const left = label.width + 10
  const right = value.width + 10
  const text = ({ says, width }, x, fill) =>
    `<text x="${x + 5}" y="14" textLength="${width}" fill="${fill}">${says}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${left + right}" height="20" role="img" aria-label="${label.says}: ${value.says}">
  <path fill="#14110d" d="M0 0h${left}v20H0z"/>
  <path fill="#ddb049" d="M${left} 0h${right}v20H${left}z"/>
  <g font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    ${text(label, 0, '#fff')}
    ${text(value, left, '#14110d')}
  </g>
</svg>
`
}

const widthOfVersion = (version) =>
  Math.ceil(
    [...version].reduce(
      (sum, sign) => sum + (/\d/.test(sign) ? 7 : sign === '.' ? 4 : 6.5),
      0,
    ),
  )

/** Every badge as [file, what is in it]. */
export const badges = (version) =>
  [
    [
      'npm',
      { says: 'npm', width: 25 },
      { says: `v${version}`, width: widthOfVersion(`v${version}`) },
    ],
    [
      'dependencies',
      { says: 'dependencies', width: 75 },
      { says: '0', width: 7 },
    ],
    ['license', { says: 'license', width: 37 }, { says: 'MIT', width: 21 }],
  ].map(([name, label, value]) => [
    path.join(ROOT, 'docs/assets', `badge-${name}.svg`),
    badge(label, value),
  ])
