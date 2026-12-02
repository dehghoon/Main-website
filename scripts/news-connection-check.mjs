// Run explicitly in the deployment environment. Prints statuses, never credentials.
const env = process.env;
const token = env.COMMAND_CENTER_GITHUB_WRITE_TOKEN || env.GPT7_GITHUB_TOKEN || env.WORKBOOK_GITHUB_TOKEN;
const result = { credentialConfigured: Boolean(token) };
try {
  if (token) {
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const base = 'https://api.github.com/repos/dehghoon/Main-website';
    const head = await fetch(`${base}/git/ref/heads/main`, { headers });
    result.read = head.status;
    if (head.ok) {
      const { object } = await head.json();
      const branch = `news-upload-check-${Date.now()}`;
      const created = await fetch(`${base}/git/refs`, { method: 'POST', headers, body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: object.sha }) });
      result.create = created.status;
      if (created.status === 201) result.cleanup = (await fetch(`${base}/git/refs/heads/${branch}`, { method: 'DELETE', headers })).status;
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
