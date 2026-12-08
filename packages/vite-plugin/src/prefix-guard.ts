import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Connect } from 'vite';

type PrefixHandler = (req: IncomingMessage, res: ServerResponse) => void;

export function createPrefixGuard(
  basePath: string,
  handler: PrefixHandler
): Connect.NextHandleFunction {
  const prefix = basePath === '/' ? '' : basePath.slice(0, -1);

  return (req, res, next): void => {
    const { url } = req;
    if (!url) {
      return next();
    }
    if (prefix === '') {
      handler(req, res);
      return;
    }
    if (redirectToTrailingSlash(prefix, url, res)) {
      return;
    }
    if (!url.startsWith(`${prefix}/`)) {
      next();
      return;
    }
    req.url = url.slice(prefix.length);
    handler(req, res);
  };
}

/**
 * Adds the trailing slash Storybook's relative asset URLs depend on to a request for the mount
 * path itself, keeping its query string, for hosts that would serve the directory index as is.
 */
export function createTrailingSlashRedirect(prefix: string): Connect.NextHandleFunction {
  return (req, res, next): void => {
    if (!req.url || !redirectToTrailingSlash(prefix, req.url, res)) {
      next();
    }
  };
}

function redirectToTrailingSlash(prefix: string, url: string, res: ServerResponse): boolean {
  if (url !== prefix && !url.startsWith(`${prefix}?`)) {
    return false;
  }
  res.statusCode = 302;
  res.setHeader('Location', `${prefix}/${url.slice(prefix.length)}`);
  res.end();
  return true;
}
