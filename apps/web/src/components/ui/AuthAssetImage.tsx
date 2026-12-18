'use client';

import * as React from 'react';
import { rawBlobRequest } from '@/lib/api-client';
import { useAuth } from '@/providers/AuthProvider';

export interface AuthAssetImageProps {
  path: string | null;
  alt: string;
  className?: string;
}

/**
 * Fetches an authenticated private storage image asset as a Blob
 * and renders it via an ephemeral Object URL.
 */
export function AuthAssetImage({ path, alt, className }: AuthAssetImageProps) {
  const { session } = useAuth();
  const [src, setSrc] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!path || !session?.accessToken) {
      setSrc(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    void rawBlobRequest(path, session.accessToken)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, session?.accessToken]);

  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} />;
}
