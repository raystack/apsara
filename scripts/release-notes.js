// Prints the GitHub release notes for a tag, grouped by the `scope: <name>`
// labels of each PR. Usage: node scripts/release-notes.js <tag>
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const semver = require('semver');

const PR_LINE = /^\* (.+) by @(\S+) in \S+\/pull\/(\d+)$/;
const TITLE = /^(?:(?:feat|fix|refactor|test|chore): )?(?:\[([^\]]+)\] )?(.+)$/;
const GENERAL = 'General changes';
const DOCS = 'Docs';

const tag = process.argv[2];
const repo = process.env.GITHUB_REPOSITORY || 'raystack/apsara';
const [owner, name] = repo.split('/');
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });

if (!semver.valid(tag)) {
  console.error('Usage: node scripts/release-notes.js <tag>');
  process.exit(1);
}

// A stable release lists everything since the previous stable release, so
// it covers the release candidates before it.
const isPrerelease = semver.prerelease(tag) !== null;
const previousTag = execFileSync('git', ['tag', '--list', 'v*'], {
  encoding: 'utf8'
})
  .split('\n')
  .filter(
    t =>
      semver.valid(t) &&
      semver.lt(t, tag) &&
      (isPrerelease || !semver.prerelease(t))
  )
  .sort(semver.rcompare)[0];

const generated = gh(
  'api',
  `repos/${repo}/releases/generate-notes`,
  '-f',
  `tag_name=${tag}`,
  '-f',
  'target_commitish=main',
  ...(previousTag ? ['-f', `previous_tag_name=${previousTag}`] : []),
  '--jq',
  '.body'
);

const tailStart = generated.search(
  /^(## New Contributors|\*\*Full Changelog)/m
);
const prLines = tailStart === -1 ? generated : generated.slice(0, tailStart);
const tail = tailStart === -1 ? '' : generated.slice(tailStart);
const prs = prLines
  .split('\n')
  .map(line => line.match(PR_LINE))
  .filter(Boolean)
  .map(([, title, author, number]) => ({ title, author, number }));

const labels = new Map();
if (prs.length) {
  const fields = prs.map(
    ({ number }) =>
      `pr${number}: pullRequest(number: ${number}) { labels(first: 20) { nodes { name } } }`
  );
  const query = `{ repository(owner: "${owner}", name: "${name}") { ${fields.join(' ')} } }`;
  const { repository } = JSON.parse(
    gh('api', 'graphql', '-f', `query=${query}`)
  ).data;
  for (const { number } of prs) {
    const nodes = repository[`pr${number}`].labels.nodes;
    labels.set(
      number,
      nodes.map(label => label.name.toLowerCase())
    );
  }
}

const lib = path.join(__dirname, '../packages/react');
// Export names give the casing a scope cannot, for example OTPField.
const exportNames = new Map(
  fs
    .readFileSync(path.join(lib, 'index.tsx'), 'utf8')
    .match(/\b[A-Z]\w*/g)
    .map(name => [name.toLowerCase(), name])
);
const isTitleScope = scope =>
  scope === 'docs' || fs.existsSync(path.join(lib, 'components', scope));

const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);
const heading = scope => {
  if (scope === 'all') return GENERAL;
  if (scope === 'docs') return DOCS;
  return (
    exportNames.get(scope.replaceAll('-', '')) ??
    scope.split('-').map(capitalize).join('')
  );
};

const sections = new Map();
for (const { title, author, number } of prs) {
  const prLabels = labels.get(number);
  const [, titleScopes, summary] = title.match(TITLE);
  let scopes = prLabels
    .filter(label => label.startsWith('scope:'))
    .map(label => label.slice('scope:'.length).trim());
  // PRs merged before the scope labels name their component in the title.
  if (scopes.length === 0) {
    scopes = (titleScopes?.split(', ') ?? []).filter(isTitleScope);
  }
  const breaking = prLabels.includes('breaking change')
    ? '**Breaking change:** '
    : '';
  const line = `- ${breaking}${capitalize(summary)} (#${number}) by @${author}`;
  for (const section of new Set(
    scopes.length ? scopes.map(heading) : [GENERAL]
  )) {
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(line);
  }
}

// General changes first, then components, then docs.
const rank = section => (section === GENERAL ? 0 : section === DOCS ? 2 : 1);
const body = [...sections.keys()]
  .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  .map(section => `### ${section}\n\n${sections.get(section).join('\n')}`)
  .join('\n\n');

process.stdout.write(
  [sections.size ? `## What's Changed\n\n${body}` : '', tail.trim()]
    .filter(Boolean)
    .join('\n\n') + '\n'
);
