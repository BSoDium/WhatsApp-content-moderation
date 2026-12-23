import { ShieldAlert } from 'lucide-react';
import { Notice } from './Notice';

const README_AUTH_URL = 'https://github.com/BSoDium/WhatsApp-content-moderation#auth-model';

// Persistent and not dismissible: authRequired: false is a standing fact about the deployment.
export function DirectAccessWarning() {
  return (
    <Notice tone="caution" icon={ShieldAlert} title="Not access-restricted" className="bg-foreground/5">
      You're connected without Tailscale, so anyone on your network can open this page.{' '}
      <a href={README_AUTH_URL} target="_blank" rel="noreferrer">
        Learn more
      </a>
    </Notice>
  );
}
