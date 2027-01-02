/**
 * Google, as far as `npm run setup` needs it. It answers like the real one, also while a part isn't
 * switched on yet, and remembers every request. Only a real Firebase project proves the rest.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export const REFRESH_TOKEN = 'the-long-lived-token';
export const ACCESS_TOKEN = 'the-short-lived-token';
const ENV = {
  projects: 'FIREBASE_RESOURCEMANAGER_URL',
  services: 'FIREBASE_SERVICE_USAGE_URL',
  firebase: 'FIREBASE_API_URL',
  firestore: 'FIRESTORE_URL',
  rules: 'FIREBASE_RULES_URL',
  hosting: 'FIREBASE_HOSTING_API_URL',
  identity: 'FIREBASE_IDENTITY_URL',
  token: 'FIREBASE_TOKEN_URL',
  iam: 'FIREBASE_IAM_URL',
};

export interface Project {
  firebase: boolean;
  services: Set<string>;
  database?: { type: string; locationId: string; databaseEdition: string };
  rules?: string;
  apps: { appId: string; displayName: string }[];
  sites: { name: string; type: string }[];
  config?: any;
  users: { localId: string; email: string; password?: string; lastLoginAt?: string }[];
  team: Map<string, any>;
}
export const empty = (): Project => ({ firebase: true, services: new Set(), apps: [], sites: [], users: [], team: new Map() });

interface Asked {
  service: string;
  method: string;
  path: string;
  authorization: string | undefined;
  body: any;
}

export async function fakeGoogle() {
  const projects = new Map<string, Project>();
  const rulesets = new Map<string, string>();
  const emails: { to: string; kind: string }[] = [];
  const asked: Asked[] = [];
  const state = { projects, emails, asked, acceptedTerms: true, takenSites: [] as string[], refuseNext: null as string | null };
  const no = (code: number, message: string, details: object[] = []) => ({ code, body: { error: { code, message, details } } });
  const off = (name: string) => no(403, `${name} has not been used in this project before or it is disabled.`, [{ reason: 'SERVICE_DISABLED' }]);

  function answer({ service, method, path, body }: Asked): { code?: number; body: any } {
    const [address, query = ''] = path.split('?') as [string, string?];
    const asks = new URLSearchParams(query);
    const is = (wanted: string, pattern: RegExp) => (method === wanted ? pattern.exec(address) : null);
    if (service === 'token') return { body: { access_token: ACCESS_TOKEN, expires_in: 3600 } };
    if (state.refuseNext && path.includes(state.refuseNext)) {
      state.refuseNext = null;
      return no(500, 'Something broke halfway.');
    }
    if (service === 'projects' && is('POST', /^v1\/projects$/)) {
      if (projects.has(body.projectId)) return no(409, 'Requested entity already exists');
      projects.set(body.projectId, { ...empty(), firebase: false });
      return { body: { name: 'operations/cp.1' } };
    }
    if (address.includes('testIamPermissions')) return { body: { permissions: body.permissions } };
    if (/^v1(beta1)?\/(.+\/)?operations\//.test(address)) return { body: { name: address, done: true, response: {} } };
    if (service === 'firebase' && is('POST', /^v1alpha\/firebase:provisionFirebaseApp$/)) {
      const project = projects.get(body.parent.split('/')[1])!;
      project.config ??= { signIn: { email: { enabled: body.firebaseAuthInput.emailAuthProviderMode === 'PROVIDER_ENABLED' } } };
      return { body: { name: 'operations/auth.1' } };
    }
    if (service === 'identity' && address === 'v1/accounts:sendOobCode') {
      emails.push({ to: body.email, kind: body.requestType });
      return { body: {} };
    }
    const id = /projects\/([a-z0-9-]+)/.exec(address)?.[1] ?? '';
    const project = projects.get(id);
    if (!project) return no(403, 'The caller does not have permission');
    if (service === 'projects') return { body: { projectId: id, lifecycleState: 'ACTIVE' } };
    if (service === 'services') {
      if (method === 'GET') return { body: { state: 'ENABLED' } };
      for (const one of body.serviceIds) project.services.add(one);
      return { body: { name: 'operations/s.1' } };
    }
    if (service === 'firebase') {
      if (address.endsWith(':addFirebase')) {
        if (!state.acceptedTerms) return no(403, 'The caller does not have permission', [{ detail: 'Firebase Tos Not Accepted' }]);
        project.firebase = true;
        return { body: { name: 'operations/f.1' } };
      }
      if (!project.firebase) return no(404, 'Requested entity was not found.');
      if (address.endsWith('/config')) return { body: { apiKey: `AIza-${id}`, authDomain: `${id}.firebaseapp.com` } };
      if (is('POST', /webApps$/)) {
        project.apps.push({ appId: '1:2:web:3', displayName: body.displayName });
        return { body: { name: 'operations/w.1' } };
      }
      if (/:searchApps$|webApps$/.test(address)) return { body: { apps: project.apps } };
      return { body: { projectId: id, projectNumber: '123' } };
    }
    if (service === 'firestore') {
      if (!project.services.has('firestore.googleapis.com')) return off('Firestore');
      if (is('POST', /\/databases$/)) {
        project.database = body;
        return { body: { name: `projects/${id}/databases/(default)/operations/1` } };
      }
      if (!project.database) return no(404, 'The database (default) does not exist');
      if (is('GET', /databases\/\(default\)$/)) return { body: project.database };
      if (address.endsWith(':runQuery')) {
        const owners = [...project.team].filter(([, fields]) => fields.role.stringValue === 'owner');
        return { body: owners.length ? owners.map(([uid, fields]) => ({ document: { name: `projects/${id}/databases/(default)/documents/team/${uid}`, fields } })) : [{ readTime: 'now' }] };
      }
      if (is('POST', /documents\/team$/)) {
        const uid = asks.get('documentId')!;
        if (project.team.has(uid)) return no(409, 'Document already exists');
        project.team.set(uid, body.fields);
        return { body: {} };
      }
      // Indexes, which the Firebase command line puts in.
      return { body: method === 'GET' ? {} : { name: `projects/${id}/databases/(default)/operations/2` } };
    }
    if (service === 'rules') {
      if (address.endsWith(':test')) return { body: {} };
      if (is('POST', /rulesets$/)) {
        const name = `projects/${id}/rulesets/${rulesets.size}`;
        rulesets.set(name, body.source.files[0].content);
        return { body: { name } };
      }
      if (/rulesets\//.test(address)) return { body: { source: { files: [{ content: rulesets.get(address.replace('v1/', '')) ?? project.rules }] } } };
      const release = { name: `projects/${id}/releases/cloud.firestore`, rulesetName: `projects/${id}/rulesets/now`, createTime: '2027' };
      if (method !== 'GET') {
        project.rules = rulesets.get((body.release ?? body).rulesetName)!;
        return { body: release };
      }
      if (address.endsWith('/releases')) return { body: { releases: project.rules ? [release] : [] } };
      return project.rules ? { body: release } : no(404, 'Requested entity was not found.');
    }
    if (service === 'hosting') {
      if (!project.services.has('firebasehosting.googleapis.com')) return off('Hosting');
      if (method === 'GET') return { body: { sites: project.sites } };
      const site = asks.get('siteId')!;
      if (state.takenSites.includes(site)) return no(400, 'Invalid name: it is already used.');
      project.sites.push({ name: `projects/${id}/sites/${site}`, type: 'DEFAULT_SITE' });
      return { body: project.sites.at(-1) };
    }
    if (service === 'identity') {
      if (!project.services.has('identitytoolkit.googleapis.com')) return off('Identity Toolkit');
      if (!project.config) return no(404, 'CONFIGURATION_NOT_FOUND');
      if (address.endsWith('/config')) {
        if (method === 'PATCH') {
          // Only what is in the mask, like the real one.
          for (const key of asks.get('updateMask')!.split(',')) {
            if (key === 'signIn.email') project.config.signIn = { ...project.config.signIn, email: body.signIn.email };
            else project.config[key] = body[key];
          }
        }
        return { body: project.config };
      }
      if (address.endsWith('accounts:lookup')) {
        const { email = [], localId = [] } = body;
        const user = project.users.find((one) => email.includes(one.email) || localId.includes(one.localId));
        return { body: user ? { users: [user] } : {} };
      }
      if (is('POST', /\/accounts$/)) {
        if (project.users.some((one) => one.email === body.email)) return no(400, 'EMAIL_EXISTS');
        project.users.push(body);
        return { body: { localId: body.localId } };
      }
    }
    return no(501, `Not in the made-up Google: ${service} ${method} ${path}`);
  }

  const server = createServer(async (request, response) => {
    let text = '';
    for await (const part of request) text += part;
    const [, service = '', path = ''] = /^\/(\w+)\/(.*)$/.exec(decodeURIComponent(request.url ?? '')) ?? [];
    const one: Asked = { service, method: request.method!, path, authorization: request.headers.authorization, body: /json/.test(request.headers['content-type'] ?? '') && text ? JSON.parse(text) : text };
    asked.push(one);
    const { code = 200, body } = answer(one);
    response.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const env = Object.fromEntries(Object.entries(ENV).map(([service, name]) => [name, `http://127.0.0.1:${port}/${service}`]));
  return { ...state, state, env, close: () => server.close() };
}
