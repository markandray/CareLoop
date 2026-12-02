import type { Language } from '@careloop/shared';
import { apiFetch } from './api';

export interface ProviderSummary {
  id: string;
  name: string;
  nameAr?: string | null;
  type: string;
}

export function getLocalizedProviderName(
  provider: { name: string; nameAr?: string | null } | null | undefined,
  language: Language,
): string | null {
  if (!provider) return null;
  if (language === 'AR' && provider.nameAr && provider.nameAr.trim().length > 0) {
    return provider.nameAr;
  }
  return provider.name;
}

let cachedProviders: ProviderSummary[] | null = null;

export async function getProviderName(
  providerId: string | null,
  language: Language = 'EN',
): Promise<string | null> {
  if (!providerId) return null;
  if (!cachedProviders) {
    try {
      const res = await apiFetch<{ items: ProviderSummary[] }>('/api/v1/providers', {
        method: 'GET',
        skipAuthRedirect: true,
      });
      cachedProviders = res.items;
    } catch {
      return null;
    }
  }
  const match = cachedProviders?.find((p) => p.id === providerId);
  return getLocalizedProviderName(match, language);
}
