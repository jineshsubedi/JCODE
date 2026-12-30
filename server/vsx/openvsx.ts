import { isValidIdPart } from './manifest.ts';

export interface VsxHttp {
  getJson(url: string): Promise<unknown>;
  getText(url: string): Promise<string>;
  getBytes(url: string, maxBytes: number): Promise<Buffer>;
}

export interface SearchHit {
  id: string;
  namespace: string;
  name: string;
  displayName: string;
  version: string;
  description: string;
  downloads: number;
  iconUrl?: string;
}

export interface Resolved {
  version: string;
  license?: string;
  downloadUrl: string;
  sha256: string;
}

const VERSION = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

export function createOpenVsxClient(opts: { baseUrl: string; http: VsxHttp }) {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const origin = new URL(base).origin;
  const sameOrigin = (u: unknown): u is string => {
    try {
      return typeof u === 'string' && new URL(u).origin === origin;
    } catch {
      return false;
    }
  };

  return {
    async search(query: string, size = 20): Promise<SearchHit[]> {
      const url = `${base}/api/-/search?query=${encodeURIComponent(query)}&size=${size}&sortBy=relevance`;
      const body = obj(await opts.http.getJson(url));
      const hits: SearchHit[] = [];
      for (const e of Array.isArray(body.extensions) ? body.extensions : []) {
        const x = obj(e);
        if (!isValidIdPart(x.namespace) || !isValidIdPart(x.name) || typeof x.version !== 'string') continue;
        const icon = obj(x.files).icon;
        hits.push({
          id: `${x.namespace}.${x.name}`,
          namespace: x.namespace,
          name: x.name,
          displayName: typeof x.displayName === 'string' && x.displayName ? x.displayName : x.name,
          version: x.version,
          description: typeof x.description === 'string' ? x.description : '',
          downloads: typeof x.downloadCount === 'number' ? x.downloadCount : 0,
          ...(sameOrigin(icon) ? { iconUrl: icon } : {}),
        });
      }
      return hits;
    },

    async resolve(namespace: string, name: string, version?: string): Promise<Resolved> {
      if (!isValidIdPart(namespace) || !isValidIdPart(name) || (version !== undefined && !VERSION.test(version))) {
        throw new Error('Invalid extension id.');
      }
      const meta = obj(await opts.http.getJson(`${base}/api/${namespace}/${name}${version ? `/${version}` : ''}`));
      const files = obj(meta.files);
      if (typeof files.download !== 'string' || typeof files.sha256 !== 'string') {
        throw new Error('The registry did not offer a download with a checksum for this extension.');
      }
      if (!sameOrigin(files.download) || !sameOrigin(files.sha256)) {
        throw new Error('The registry pointed at another site (origin) for this download; refused.');
      }
      if (typeof meta.version !== 'string' || !VERSION.test(meta.version)) throw new Error('The registry returned an invalid version.');
      const text = await opts.http.getText(files.sha256);
      const m = /^\s*([0-9a-fA-F]{64})(?:\s|$)/.exec(text);
      if (!m) throw new Error('The registry\'s checksum file is not a valid sha256.');
      return {
        version: meta.version,
        license: typeof meta.license === 'string' ? meta.license : undefined,
        downloadUrl: files.download,
        sha256: m[1].toLowerCase(),
      };
    },

    download: (url: string, maxBytes: number) => opts.http.getBytes(url, maxBytes),
  };
}
