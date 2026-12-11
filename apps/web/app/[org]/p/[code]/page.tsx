'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function ProjectIndexPage() {
  const params = useParams<{ org: string; code: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/${params.org}/p/${params.code}/cases`);
  }, [params.code, params.org, router]);
  return null;
}
