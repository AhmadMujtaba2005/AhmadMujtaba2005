import { writeFile, mkdir, readFile } from 'node:fs/promises';

const dir = new URL('./', import.meta.url);
const { username } = JSON.parse(await readFile(new URL('config.json', dir)));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN set, skipping fetch. Cards will use existing or sample data.');
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body));
  return body.data;
}

const { user } = await gql(`query($login:String!){ user(login:$login){
  followers{totalCount} pullRequests{totalCount} issues{totalCount}
  contributionsCollection{ totalCommitContributions
    contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } } } }`, { login: username });

const repos = [];
let cursor = null;
do {
  const page = (await gql(`query($login:String!,$cursor:String){ user(login:$login){
    repositories(first:100, after:$cursor, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{ stargazerCount languages(first:20){ edges{ size node{name} } } } } } }`, { login: username, cursor })).user.repositories;
  repos.push(...page.nodes);
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);

const languages = {};
for (const r of repos) for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;

const c = user.contributionsCollection;
await mkdir(new URL('data/', dir), { recursive: true });
await writeFile(new URL('data/github.json', dir), JSON.stringify({
  commits: c.totalCommitContributions,
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars: repos.reduce((n, r) => n + r.stargazerCount, 0),
  repos: repos.length,
  followers: user.followers.totalCount,
  languages,
  total: c.contributionCalendar.totalContributions,
  days: c.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
}, null, 1));
console.log('Saved profile/data/github.json');
