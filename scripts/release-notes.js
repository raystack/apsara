// Prints the GitHub release notes for a tag, grouped by the [component] in
// each PR title. Usage: node scripts/release-notes.js <tag>
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const semver = require('semver');

const PR_LINE = /^\* (.+) by @(\S+) in \S+\/pull\/(\d+)$/;
const TITLE = /^(?:feat|fix|refactor|test|chore): (?:\[([^\]]+)\] )?(.+)$/;
const GENERAL = 'General changes';

const tag = process.argv[2];
const repo = process.env.GITHUB_REPOSITORY || 'raystack/apsara';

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

const args = [
  'api',
  `repos/${repo}/releases/generate-notes`,
  '-f',
  `tag_name=${tag}`,
  '-f',
  'target_commitish=main',
  '--jq',
  '.body'
];
if (previousTag) args.push('-f', `previous_tag_name=${previousTag}`);
const generated = execFileSync('gh', args, { encoding: 'utf8' });

const lib = path.join(__dirname, '../packages/react');
// Export names give the casing a scope cannot, for example OTPField.
const exportNames = new Map(
  fs
    .readFileSync(path.join(lib, 'index.tsx'), 'utf8')
    .match(/\b[A-Z]\w*/g)
    .map(name => [name.toLowerCase(), name])
);
const isComponent = scope => fs.existsSync(path.join(lib, 'components', scope));

const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);

const sections = new Map();
const add = (section, line) => {
  if (!sections.has(section)) sections.set(section, []);
  sections.get(section).push(line);
};

const tailStart = generated.search(
  /^(## New Contributors|\*\*Full Changelog)/m
);
const prLines = tailStart === -1 ? generated : generated.slice(0, tailStart);
const tail = tailStart === -1 ? '' : generated.slice(tailStart);

for (const line of prLines.split('\n')) {
  const pr = line.match(PR_LINE);
  if (!pr) continue;
  const [, title, author, number] = pr;
  const parsed = title.match(TITLE);
  const scopes = parsed?.[1] ? parsed[1].split(', ') : [GENERAL];
  const summary = parsed ? capitalize(parsed[2]) : title;
  for (const scope of scopes) {
    add(scope, `- ${summary} (#${number}) by @${author}`);
  }
}

// General changes first, then components, then other scopes such as docs.
const heading = scope =>
  scope === GENERAL
    ? GENERAL
    : (exportNames.get(scope.replaceAll('-', '')) ??
      scope.split('-').map(capitalize).join(''));
const rank = scope => (scope === GENERAL ? 0 : isComponent(scope) ? 1 : 2);
const ordered = [...sections.keys()].sort(
  (a, b) => rank(a) - rank(b) || heading(a).localeCompare(heading(b))
);

const body = ordered
  .map(scope => `### ${heading(scope)}\n\n${sections.get(scope).join('\n')}`)
  .join('\n\n');

process.stdout.write(
  [sections.size ? `## What's Changed\n\n${body}` : '', tail.trim()]
    .filter(Boolean)
    .join('\n\n') + '\n'
);
