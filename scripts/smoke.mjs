#!/usr/bin/env node
// End-to-end smoke test against a running API.
// Usage: npm run dev   (in one terminal)
//        npm run smoke (in another)

const API = process.env.API_URL || 'http://localhost:4000';

async function json(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${res.status} ${JSON.stringify(body)}`);
  }
  return body;
}

async function main() {
  console.log('1. Health');
  const health = await json(await fetch(`${API}/api/health`));
  console.log('   ', health);

  console.log('2. Admin login');
  const login = await json(
    await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@campus.edu', password: 'Admin@123' }),
    })
  );
  console.log('   ', login.user.name, login.user.role);

  console.log('3. Load zones');
  const zones = await json(await fetch(`${API}/api/zones`));
  const zone = zones.find((z) => z.code === 'ENG-F2-Z3') || zones[0];
  console.log('   ', zone.code, zone.name);

  console.log('4. Create emergency (anonymous reporter)');
  const created = await json(
    await fetch(`${API}/api/incidents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        zoneCode: zone.code,
        type: 'MEDICAL',
        note: 'Smoke test — fainted near lab',
        lang: 'en',
        clientId: `smoke-${Date.now()}`,
      }),
    })
  );
  console.log('   ', created.publicId, created.incident.status, `${created.incident.helpersAlerted} helpers`);

  console.log('5. Reporter reads live status');
  const status = await json(
    await fetch(`${API}/api/incidents/${created.publicId}`, {
      headers: { 'x-incident-token': created.accessToken },
    })
  );
  console.log('   ', status.status, 'wave', status.wave);

  console.log('6. Admin overview');
  const overview = await json(
    await fetch(`${API}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${login.token}` },
    })
  );
  console.log(
    '   ',
    overview.activeIncidents.length,
    'active incidents ·',
    overview.volunteers.available,
    'volunteers available'
  );

  console.log('7. Force accept for rehearsal');
  const accepted = await json(
    await fetch(`${API}/api/demo/accept`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${login.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    })
  );
  console.log('   ', accepted.incident.status, '·', accepted.incident.accepted?.name, '· ETA', accepted.route?.totalEtaSeconds, 's');

  console.log('\nSMOKE TEST PASSED ✅');
}

main().catch((err) => {
  console.error('\nSMOKE TEST FAILED ❌\n', err.message);
  process.exit(1);
});
