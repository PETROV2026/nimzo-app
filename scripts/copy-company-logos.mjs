import process from 'node:process';

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const apply = process.argv.includes('--apply');

if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running this script.');
  process.exit(1);
}

async function request(path, { method = 'GET', body, headers } = {}) {
  const response = await fetch(new URL(path, url), {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function copyLogo(source, companyId) {
  const destination = `${companyId}/${source.split('/').at(-1)}`;
  await request('/storage/v1/object/copy', {
    method: 'POST',
    headers: { 'x-upsert': 'true' },
    body: { bucketId: 'company-logos', sourceKey: source, destinationKey: destination },
  });
  const updated = await request(`/rest/v1/companies?id=eq.${companyId}&logo_path=is.null`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: { logo_path: destination },
  });
  return updated.length === 1;
}

const pageSize = 1000;

async function profilesWithLogo() {
  const profiles = [];
  for (;;) {
    const page = await request(
      `/rest/v1/profiles?select=id,logo_path,company:companies(id,logo_path)&logo_path=not.is.null&company_id=not.is.null&order=created_at,id&limit=${pageSize}&offset=${profiles.length}`,
    );
    profiles.push(...page);
    if (page.length < pageSize) return profiles;
  }
}

const profiles = await profilesWithLogo();
const done = new Set(
  profiles.filter(({ company }) => company.logo_path).map(({ company }) => company.id),
);
const totals = { copied: 0, skipped: 0, failed: 0 };

for (const { id, logo_path: source, company } of profiles) {
  if (done.has(company.id)) {
    totals.skipped += 1;
    console.log(`skip  technician ${id}: company ${company.id} already has a logo`);
    continue;
  }
  try {
    const copied = !apply || (await copyLogo(source, company.id));
    totals[copied ? 'copied' : 'skipped'] += 1;
    done.add(company.id);
    console.log(`${apply ? 'copy ' : 'would copy '} ${source} -> company ${company.id}`);
  } catch (error) {
    totals.failed += 1;
    console.error(`fail  ${source}: ${error.message}`);
  }
}

console.log(`${apply ? 'Done' : 'Dry run, nothing changed'}:`, totals);
if (totals.failed > 0) process.exitCode = 1;
