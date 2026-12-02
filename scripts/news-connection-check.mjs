// Run explicitly in the deployment environment. Prints statuses, never credentials.
const env = process.env;
const credentials = ['COMMAND_CENTER_GITHUB_WRITE_TOKEN','GPT7_GITHUB_TOKEN','WORKBOOK_GITHUB_TOKEN'].filter(name=>env[name]);
const result = { credentialConfigured: credentials.length>0, credentials:[] };
try {
  for (const name of credentials) {
    const token=env[name], credential={name};
    result.credentials.push(credential);
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const base = 'https://api.github.com/repos/dehghoon/Main-website';
    const head = await fetch(`${base}/git/ref/heads/main`, { headers });
    credential.read = head.status;
    if (head.ok) {
      const { object } = await head.json();
      const branch = `news-upload-check-${Date.now()}`;
      const created = await fetch(`${base}/git/refs`, { method: 'POST', headers, body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: object.sha }) });
      credential.create = created.status;
      if (created.status === 201) credential.cleanup = (await fetch(`${base}/git/refs/heads/${branch}`, { method: 'DELETE', headers })).status;
    }
  }
  if (env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    const response = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/news-manual-publish`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ health: true }),
    });
    result.publisherStatus = response.status;
    result.publisherReady = response.ok && (await response.json()).ready === true;
  }
  console.log('NEWS_CONNECTION_CHECK', JSON.stringify(result));
} catch { console.log('NEWS_CONNECTION_CHECK', JSON.stringify({ ...result, connectionError: true })); }
